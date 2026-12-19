import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { isBeforeExpiry } from "./balance-rules";
import { canClientReschedule } from "./cancel-window";
import {
  expireDeadHolds,
  lockCalendar,
  readSchedule,
  slotIsOpen,
} from "./calendar";

export interface RescheduleOptions {
  bookingId: string;
  startsAt: Date;
  now?: Date;
  /**
   * The client moving their own session: only theirs, only before the
   * late-cancel window, and only to a time before their pack expires. Leave it
   * out for the coach, who may move any upcoming session.
   */
  clientId?: string;
}

export type RescheduleResult =
  | {
      ok: true;
      /** False when it was already at that time: nothing changed, send no email. */
      moved: boolean;
      /** Where it was before this call. */
      from: Date;
    }
  | {
      ok: false;
      reason:
        "not-found" | "started" | "too-late" | "expires-first" | "slot-taken";
    };

const MINUTE = 60_000;

/**
 * Moves a confirmed booking to another open time, keeping its purchase. Atomic
 * under the calendar lock; the booking's own time doesn't count as busy, so it
 * can move to a time near (or overlapping) where it was. Email after the commit.
 */
export async function rescheduleBooking({
  bookingId,
  startsAt,
  now = new Date(),
  clientId,
}: RescheduleOptions): Promise<RescheduleResult> {
  const { bookings, purchases } = schema;
  return getDb().transaction(async (tx): Promise<RescheduleResult> => {
    await lockCalendar(tx);
    await expireDeadHolds(tx, now);

    const [row] = await tx
      .select({
        status: bookings.status,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        expiresAt: purchases.expiresAt,
      })
      .from(bookings)
      .leftJoin(purchases, eq(bookings.purchaseId, purchases.id))
      .where(
        and(
          eq(bookings.id, bookingId),
          clientId ? eq(bookings.clientId, clientId) : undefined,
        ),
      );
    if (!row || row.status !== "confirmed") {
      return { ok: false, reason: "not-found" };
    }
    const from = row.startsAt;
    // A repeat of a move that already happened.
    if (from.getTime() === startsAt.getTime()) {
      return { ok: true, moved: false, from };
    }
    if (from <= now) return { ok: false, reason: "started" };

    if (clientId) {
      const { rules } = await readSchedule(tx, now);
      if (!canClientReschedule(from, now, rules.lateCancelHours)) {
        return { ok: false, reason: "too-late" };
      }
      if (!isBeforeExpiry(row.expiresAt ?? null, startsAt)) {
        return { ok: false, reason: "expires-first" };
      }
    }

    const minutes = (row.endsAt.getTime() - from.getTime()) / MINUTE;
    const open = await slotIsOpen(tx, startsAt, {
      now,
      minutes,
      excludeBookingId: bookingId,
    });
    if (!open) return { ok: false, reason: "slot-taken" };

    await tx
      .update(bookings)
      .set({
        startsAt,
        endsAt: new Date(startsAt.getTime() + minutes * MINUTE),
      })
      .where(eq(bookings.id, bookingId));
    return { ok: true, moved: true, from };
  });
}
