import "server-only";
import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema, type Db, type Tx } from "@/db";
import {
  choosePurchase,
  remainingSessions,
  sumBalances,
  type ClientBalance,
  type PurchaseBalance,
} from "./balance-rules";
import { occupiesSlot } from "./calendar";

// What a client has left to book. Always derived from their purchases and
// bookings, never stored and never cached. Each call is one query. Pass the
// transaction to read inside it.

export type { ClientBalance, PurchaseBalance };

async function readBalances(
  db: Db | Tx,
  where: SQL | undefined,
  now: Date,
): Promise<PurchaseBalance[]> {
  const { purchases, services, bookings } = schema;
  const usesCredit = or(
    occupiesSlot(now),
    and(eq(bookings.status, "cancelled"), eq(bookings.creditConsumed, true)),
  );
  const rows = await db
    .select({
      purchaseId: purchases.id,
      clientId: purchases.clientId,
      serviceId: purchases.serviceId,
      serviceName: services.name,
      minutes: purchases.minutes,
      status: purchases.status,
      sessions: purchases.sessions,
      expiresAt: purchases.expiresAt,
      createdAt: purchases.createdAt,
      used: sql<number>`count(${bookings.id})::int`,
    })
    .from(purchases)
    .innerJoin(services, eq(purchases.serviceId, services.id))
    .leftJoin(bookings, and(eq(bookings.purchaseId, purchases.id), usesCredit))
    .where(where)
    .groupBy(purchases.id, services.id)
    .orderBy(purchases.createdAt);
  return rows.map((purchase) => ({
    ...purchase,
    remaining: remainingSessions(purchase, purchase.used, now),
  }));
}

/** One purchase's balance, or null if there is no such purchase. */
export async function getPurchaseBalance(
  purchaseId: string,
  now: Date,
  db: Db | Tx = getDb(),
): Promise<PurchaseBalance | null> {
  const where = eq(schema.purchases.id, purchaseId);
  return (await readBalances(db, where, now))[0] ?? null;
}

/** Everything a client has bought, oldest first, expired and refunded too. */
export async function listPurchaseBalances(
  clientId: string,
  now: Date,
  db: Db | Tx = getDb(),
): Promise<PurchaseBalance[]> {
  return readBalances(db, eq(schema.purchases.clientId, clientId), now);
}

export async function getClientBalance(
  clientId: string,
  now: Date,
  db: Db | Tx = getDb(),
): Promise<ClientBalance> {
  return sumBalances(await listPurchaseBalances(clientId, now, db));
}

/** Balances for a list of clients. Every id given has an entry. */
export async function getClientBalances(
  clientIds: string[],
  now: Date,
  db: Db | Tx = getDb(),
): Promise<Map<string, ClientBalance>> {
  if (clientIds.length === 0) return new Map();
  const bought = Map.groupBy(
    await readBalances(db, inArray(schema.purchases.clientId, clientIds), now),
    (purchase) => purchase.clientId,
  );
  return new Map(
    clientIds.map((id) => [id, sumBalances(bought.get(id) ?? [])]),
  );
}

/**
 * The purchase a session starting at `startsAt` comes out of, or null if the
 * client has nothing that covers it. Call after `lockCalendar` and write the
 * booking in the same transaction, or two bookings could spend one credit.
 */
export async function pickPurchaseToSpend(
  tx: Tx,
  { clientId, startsAt, now }: { clientId: string; startsAt: Date; now: Date },
): Promise<PurchaseBalance | null> {
  return choosePurchase(
    await listPurchaseBalances(clientId, now, tx),
    startsAt,
  );
}
