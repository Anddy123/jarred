import "server-only";
import {
  and,
  asc,
  eq,
  gt,
  isNotNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { schema, type Db, type Tx } from "@/db";
import {
  isSlotOpen,
  parseScheduleRules,
  type CalendarInput,
  type Schedule,
} from "../schedule";
import { parseTimeOffDates } from "../time-off";

// The database side of the availability engine. Nothing here is cached: these
// reads decide whether a booking may be written.

const CALENDAR_LOCK = 727_001;

/**
 * Serialises everything that creates, moves or confirms a booking. Take it
 * first in the transaction, before reading the calendar; it is released when the
 * transaction ends.
 */
export async function lockCalendar(tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${CALENDAR_LOCK})`);
}

/**
 * Cancels holds whose time is up. Reads already ignore them, but the overlap
 * constraint can't look at the clock, so clear them before writing.
 */
export async function expireDeadHolds(tx: Tx, now: Date): Promise<void> {
  await tx
    .update(schema.bookings)
    .set({ status: "cancelled", cancelledAt: now })
    .where(
      and(
        eq(schema.bookings.status, "pending"),
        lte(schema.bookings.holdExpiresAt, now),
      ),
    );
}

export async function readSchedule(db: Db | Tx, now: Date): Promise<Schedule> {
  const [row] = await db.select().from(schema.availability).limit(1);
  if (!row) throw new Error("availability has not been seeded");
  const timeOff = await db
    .select()
    .from(schema.timeOff)
    .orderBy(asc(schema.timeOff.sort));
  return {
    days: row.days,
    rules: parseScheduleRules(row.rules),
    timeOff: timeOff.flatMap((entry) => {
      if (entry.startsOn && entry.endsOn) {
        return [{ startsOn: entry.startsOn, endsOn: entry.endsOn }];
      }
      // Saved before the structured columns existed.
      return parseTimeOffDates(entry.dates, now) ?? [];
    }),
  };
}

/** Bookings that are on the calendar: confirmed, or held and not yet lapsed. */
export function occupiesSlot(now: Date): SQL | undefined {
  const { bookings } = schema;
  return or(
    eq(bookings.status, "confirmed"),
    and(
      eq(bookings.status, "pending"),
      isNotNull(bookings.holdExpiresAt),
      gt(bookings.holdExpiresAt, now),
    ),
  );
}

interface CalendarOptions {
  now: Date;
  /** Session length. */
  minutes: number;
  /** A booking to look past: the one being moved, or the visitor's own hold. */
  excludeBookingId?: string;
}

/** Everything the engine needs to say which slots are open. */
export async function readCalendar(
  db: Db | Tx,
  { now, minutes, excludeBookingId }: CalendarOptions,
): Promise<CalendarInput> {
  const { bookings } = schema;
  const schedule = await readSchedule(db, now);
  // A day back, so today's finished sessions still count towards the day's max.
  const from = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const busy = await db
    .select({ startsAt: bookings.startsAt, endsAt: bookings.endsAt })
    .from(bookings)
    .where(
      and(
        gt(bookings.endsAt, from),
        occupiesSlot(now),
        excludeBookingId ? ne(bookings.id, excludeBookingId) : undefined,
      ),
    );
  return { ...schedule, now, minutes, busy };
}

/** Call after `lockCalendar`, so the answer still holds when you write. */
export async function slotIsOpen(
  tx: Tx,
  startsAt: Date,
  options: CalendarOptions,
): Promise<boolean> {
  return isSlotOpen(await readCalendar(tx, options), startsAt);
}
