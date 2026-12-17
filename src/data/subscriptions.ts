import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema, type Db, type Tx } from "@/db";
import { hasProgrammingAccess } from "./subscription-access";

// Reads of the subscriptions table. Per client, so nothing here is cached.

const { clients, subscriptions } = schema;

// Stripe is still billing these, or will again once the card is fixed.
const LIVE_STATUSES = ["active", "trialing", "past_due", "unpaid", "paused"];

const isLive = (status: string) => LIVE_STATUSES.includes(status);

export interface ClientSubscription {
  status: string;
  /** False once Stripe has ended it: there is nothing left to manage. */
  live: boolean;
  stripeCustomerId: string;
  currentPeriodEnd: Date | null;
  paidThrough: Date | null;
  cancelAtPeriodEnd: boolean;
}

/**
 * The subscription that speaks for a client: one that grants access, else one
 * still live, else the latest. Null if they never subscribed.
 */
export async function getClientSubscription(
  clientId: string,
  now = new Date(),
): Promise<ClientSubscription | null> {
  return (await getClientSubscriptions([clientId], now)).get(clientId) ?? null;
}

/** The same for a list of clients. Those who never subscribed have no entry. */
export async function getClientSubscriptions(
  clientIds: string[],
  now: Date,
): Promise<Map<string, ClientSubscription>> {
  if (clientIds.length === 0) return new Map();
  const rows = await getDb()
    .select({
      clientId: subscriptions.clientId,
      status: subscriptions.status,
      stripeCustomerId: subscriptions.stripeCustomerId,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      paidThrough: subscriptions.paidThrough,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
    })
    .from(subscriptions)
    .where(inArray(subscriptions.clientId, clientIds))
    .orderBy(desc(subscriptions.createdAt));
  const found = new Map<string, ClientSubscription>();
  for (const id of clientIds) {
    const own = rows.filter((row) => row.clientId === id);
    const row =
      own.find((candidate) => hasProgrammingAccess(candidate, now)) ??
      own.find((candidate) => isLive(candidate.status)) ??
      own[0];
    if (!row) continue;
    found.set(id, {
      status: row.status,
      live: isLive(row.status),
      stripeCustomerId: row.stripeCustomerId,
      currentPeriodEnd: row.currentPeriodEnd,
      paidThrough: row.paidThrough,
      cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    });
  }
  return found;
}

/** Ids of every subscription Stripe is still billing to this email's client. */
export async function liveSubscriptionsFor(
  db: Db | Tx,
  email: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: subscriptions.stripeSubscriptionId })
    .from(subscriptions)
    .innerJoin(clients, eq(subscriptions.clientId, clients.id))
    .where(
      and(
        eq(sql`lower(${clients.email})`, email.trim().toLowerCase()),
        inArray(subscriptions.status, LIVE_STATUSES),
      ),
    );
  return rows.map((row) => row.id);
}
