import "server-only";
import { and, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema, type Db, type Tx } from "@/db";
import type { Service } from "../types";
import { expireDeadHolds, lockCalendar, slotIsOpen } from "./calendar";
import type { BookingInput } from "./input";
import { canSubscribe } from "./subscription";

const MINUTE = 60_000;

// Stripe's minimum session life is 30 minutes. The hold outlives the session, so
// nobody can pay for a slot that has already been released.
export const CHECKOUT_MINUTES = 31;
export const HOLD_MINUTES = CHECKOUT_MINUTES + 5;

// Enough for a second go in another browser, too few to block the calendar.
const MAX_LIVE_HOLDS_PER_EMAIL = 2;

export type HoldResult =
  | { ok: true; bookingId: string }
  | { ok: false; reason: "slot-taken" | "too-many-holds" | "cannot-subscribe" };

/** Writes a pending booking that holds the slot while the visitor pays. */
export async function createHold(
  input: BookingInput,
  service: Service,
  now: Date,
): Promise<HoldResult> {
  const { bookings } = schema;
  const startsAt = new Date(input.startsAt);

  return getDb().transaction(async (tx): Promise<HoldResult> => {
    await lockCalendar(tx);
    await expireDeadHolds(tx, now);

    const [held] = await tx
      .select({ total: count() })
      .from(bookings)
      .where(
        and(
          eq(bookings.status, "pending"),
          eq(sql`lower(${bookings.contactEmail})`, input.email.toLowerCase()),
        ),
      );
    if (held.total >= MAX_LIVE_HOLDS_PER_EMAIL) {
      return { ok: false, reason: "too-many-holds" };
    }

    if (service.type === "sub" && !(await canSubscribe(tx, input.email))) {
      return { ok: false, reason: "cannot-subscribe" };
    }

    const { minutes } = service;
    if (!(await slotIsOpen(tx, startsAt, { now, minutes }))) {
      return { ok: false, reason: "slot-taken" };
    }

    const [row] = await tx
      .insert(bookings)
      .values({
        serviceId: service.id,
        contactName: input.name,
        contactEmail: input.email,
        contactPhone: input.phone,
        goal: input.goal,
        notes: input.notes,
        startsAt,
        endsAt: new Date(startsAt.getTime() + minutes * MINUTE),
        status: "pending",
        holdExpiresAt: new Date(now.getTime() + HOLD_MINUTES * MINUTE),
        createdAt: now,
      })
      .returning({ id: bookings.id });
    return { ok: true, bookingId: row.id };
  });
}

/** Frees a slot nobody paid for. Never touches a confirmed booking. */
export async function releaseHold(
  bookingId: string,
  now: Date,
  db: Db | Tx = getDb(),
): Promise<void> {
  await db
    .update(schema.bookings)
    .set({ status: "cancelled", cancelledAt: now })
    .where(
      and(
        eq(schema.bookings.id, bookingId),
        eq(schema.bookings.status, "pending"),
      ),
    );
}

/** `id` if it is still an unpaid hold. It comes from a cookie, so check it. */
export async function findPendingHold(
  id: string | undefined,
): Promise<string | undefined> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return undefined;
  const [hold] = await getDb()
    .select({ id: schema.bookings.id })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.id, parsed.data),
        eq(schema.bookings.status, "pending"),
      ),
    );
  return hold?.id;
}
