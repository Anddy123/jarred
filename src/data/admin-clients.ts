import "server-only";
import { and, asc, count, eq, gt, inArray, min, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { paginate, type Page } from "@/lib/pagination";
import { getClientBalances, type ClientBalance } from "./booking/balance";
import { formatSessionTime } from "./schedule";
import { subscriptionLabel } from "./subscription-status";
import { getClientSubscriptions } from "./subscriptions";

// The coach's client list. One query per column, however many clients are on the
// page. Never cached.

const PAGE_SIZE = 25;

export interface ClientListRow {
  id: string;
  /** Null until they book: signing in only asks for an email. */
  name: string | null;
  email: string;
  phone: string | null;
  /** 0 of 0 when there is nothing left to book. */
  balance: ClientBalance;
  /** Null if they never subscribed. */
  subscription: string | null;
  /** Phoenix time. */
  nextSession: { day: string; time: string } | null;
}

async function nextSessions(
  clientIds: string[],
  now: Date,
): Promise<Map<string | null, Date | null>> {
  if (clientIds.length === 0) return new Map();
  const { bookings } = schema;
  const rows = await getDb()
    .select({ clientId: bookings.clientId, startsAt: min(bookings.startsAt) })
    .from(bookings)
    .where(
      and(
        inArray(bookings.clientId, clientIds),
        eq(bookings.status, "confirmed"),
        gt(bookings.startsAt, now),
      ),
    )
    .groupBy(bookings.clientId);
  return new Map(rows.map((row) => [row.clientId, row.startsAt]));
}

export async function listClients(
  requestedPage: string | string[] | undefined,
  now: Date,
): Promise<Page & { rows: ClientListRow[]; total: number }> {
  const { clients } = schema;
  const db = getDb();
  const [{ total }] = await db.select({ total: count() }).from(clients);
  const { offset, ...page } = paginate(requestedPage, total, PAGE_SIZE);

  const people = await db
    .select({
      id: clients.id,
      name: clients.name,
      email: clients.email,
      phone: clients.phone,
    })
    .from(clients)
    .orderBy(
      sql`lower(coalesce(${clients.name}, ${clients.email}))`,
      asc(clients.id),
    )
    .limit(PAGE_SIZE)
    .offset(offset);

  const ids = people.map((person) => person.id);
  const [balances, subscriptions, sessions] = await Promise.all([
    getClientBalances(ids, now),
    getClientSubscriptions(ids, now),
    nextSessions(ids, now),
  ]);

  return {
    ...page,
    total,
    rows: people.map((person) => {
      const subscription = subscriptions.get(person.id);
      const next = sessions.get(person.id);
      return {
        ...person,
        balance: balances.get(person.id)!,
        subscription: subscription ? subscriptionLabel(subscription) : null,
        nextSession: next ? formatSessionTime(next) : null,
      };
    }),
  };
}
