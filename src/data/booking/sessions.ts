import "server-only";
import { and, asc, eq, gt, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { formatSessionTime } from "../schedule";

// A client's own sessions. Every read takes the client, so a booking id from the
// browser can't reach someone else's. Never cached.

const { bookings, services, purchases } = schema;

export interface ClientSession {
  id: string;
  serviceName: string;
  where: string;
  startsAt: string;
  minutes: number;
  /** "Thu, Dec 17" and "5:30 AM", in Phoenix. */
  dayLabel: string;
  timeLabel: string;
  /** Booked with a purchase's credit; a kickoff call isn't. */
  paid: boolean;
  /** When the purchase it uses runs out, or null if never (or no purchase). */
  expiresAt: string | null;
}

async function confirmedSessions(
  clientId: string,
  where: SQL,
): Promise<ClientSession[]> {
  const rows = await getDb()
    .select({
      id: bookings.id,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      serviceName: services.name,
      booking: services.booking,
      purchaseId: bookings.purchaseId,
      expiresAt: purchases.expiresAt,
    })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .leftJoin(purchases, eq(bookings.purchaseId, purchases.id))
    .where(
      and(
        eq(bookings.clientId, clientId),
        eq(bookings.status, "confirmed"),
        where,
      ),
    )
    .orderBy(asc(bookings.startsAt));
  return rows.map((row) => {
    const { day, time } = formatSessionTime(row.startsAt);
    return {
      id: row.id,
      serviceName: row.serviceName,
      where: row.booking.where,
      startsAt: row.startsAt.toISOString(),
      minutes: (row.endsAt.getTime() - row.startsAt.getTime()) / 60_000,
      dayLabel: day,
      timeLabel: time,
      paid: row.purchaseId !== null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
    };
  });
}

/** Booked sessions that haven't ended, soonest first. */
export async function listUpcomingSessions(
  clientId: string,
  now: Date,
): Promise<ClientSession[]> {
  return confirmedSessions(clientId, gt(bookings.endsAt, now));
}

/** One of this client's booked sessions, or null if it isn't theirs. */
export async function getClientSession(
  clientId: string,
  bookingId: string,
): Promise<ClientSession | null> {
  const [session] = await confirmedSessions(
    clientId,
    eq(bookings.id, bookingId),
  );
  return session ?? null;
}
