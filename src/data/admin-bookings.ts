import "server-only";
import { and, asc, count, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { paginate, type Page } from "@/lib/pagination";
import { formatSessionTime } from "./schedule";

// The coach's calendar as a list. Never cached.

const PAGE_SIZE = 25;

export interface UpcomingBooking {
  id: string;
  /** Phoenix time, like everything else on the screen. */
  day: string;
  time: string;
  minutes: number;
  /** In progress, so too late to cancel. */
  started: boolean;
  // As given for this booking, which may differ from the client's record.
  name: string;
  email: string;
  phone: string;
  service: string;
  /** "none" is a call that comes with a subscription. */
  funding: "pack" | "single" | "none";
  goal: string;
  notes: string;
  /** UTC. */
  startsAt: string;
}

/**
 * Confirmed sessions that haven't finished, soonest first. Unpaid holds are left
 * out: nobody has paid, and they lapse by themselves.
 */
export async function listUpcomingBookings(
  requestedPage: string | string[] | undefined,
  now: Date,
): Promise<Page & { rows: UpcomingBooking[]; total: number }> {
  const { bookings, services, purchases } = schema;
  const db = getDb();
  const upcoming = and(
    eq(bookings.status, "confirmed"),
    gt(bookings.endsAt, now),
  );

  const [{ total }] = await db
    .select({ total: count() })
    .from(bookings)
    .where(upcoming);
  const { offset, ...page } = paginate(requestedPage, total, PAGE_SIZE);

  const rows = await db
    .select({
      booking: bookings,
      service: services.name,
      bought: purchases.sessions,
    })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .leftJoin(purchases, eq(bookings.purchaseId, purchases.id))
    .where(upcoming)
    .orderBy(asc(bookings.startsAt), asc(bookings.id))
    .limit(PAGE_SIZE)
    .offset(offset);

  return {
    ...page,
    total,
    rows: rows.map((row) => toUpcoming(row, now)),
  };
}

/** One confirmed session that hasn't finished, for the coach to move. */
export async function getUpcomingBooking(
  id: string,
  now: Date,
): Promise<UpcomingBooking | null> {
  const { bookings, services, purchases } = schema;
  const [row] = await getDb()
    .select({
      booking: bookings,
      service: services.name,
      bought: purchases.sessions,
    })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .leftJoin(purchases, eq(bookings.purchaseId, purchases.id))
    .where(
      and(
        eq(bookings.id, id),
        eq(bookings.status, "confirmed"),
        gt(bookings.endsAt, now),
      ),
    );
  return row ? toUpcoming(row, now) : null;
}

function toUpcoming(
  {
    booking,
    service,
    bought,
  }: {
    booking: typeof schema.bookings.$inferSelect;
    service: string;
    bought: number | null;
  },
  now: Date,
): UpcomingBooking {
  return {
    id: booking.id,
    ...formatSessionTime(booking.startsAt),
    minutes: (booking.endsAt.getTime() - booking.startsAt.getTime()) / 60_000,
    started: booking.startsAt <= now,
    name: booking.contactName,
    email: booking.contactEmail,
    phone: booking.contactPhone,
    service,
    funding: bought === null ? "none" : bought > 1 ? "pack" : "single",
    goal: booking.goal,
    notes: booking.notes,
    startsAt: booking.startsAt.toISOString(),
  };
}
