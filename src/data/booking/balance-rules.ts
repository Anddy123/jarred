// The rules for spending a purchase. Pure, so they can be tested without a
// database; balance.ts applies them to real rows.

export interface PurchaseBalance {
  purchaseId: string;
  clientId: string;
  /** What was bought: a session booked with this credit is one of these. */
  serviceId: string;
  serviceName: string;
  /** How long one of its sessions is, as sold. */
  minutes: number;
  status: "active" | "refunded";
  /** Sessions bought. */
  sessions: number;
  /** Sessions booked, or cancelled too late to get back. */
  used: number;
  /** Sessions that can still be booked: 0 once refunded or expired. */
  remaining: number;
  /** Null means the sessions never expire. */
  expiresAt: Date | null;
  createdAt: Date;
}

export interface ClientBalance {
  remaining: number;
  /** Sessions bought in the purchases that still have some left. */
  sessions: number;
}

/**
 * A session must start before its pack expires; one starting at that very moment
 * is too late. With the current time as `at`, whether the pack is still good.
 */
export function isBeforeExpiry(expiresAt: Date | null, at: Date): boolean {
  return expiresAt === null || at < expiresAt;
}

export function remainingSessions(
  purchase: Pick<PurchaseBalance, "status" | "sessions" | "expiresAt">,
  used: number,
  now: Date,
): number {
  if (purchase.status !== "active") return 0;
  if (!isBeforeExpiry(purchase.expiresAt, now)) return 0;
  return Math.max(purchase.sessions - used, 0);
}

/**
 * The purchase a session starting at `startsAt` should come out of: the one
 * expiring soonest, never-expiring last, and the oldest of equals.
 */
export function choosePurchase(
  purchases: PurchaseBalance[],
  startsAt: Date,
): PurchaseBalance | null {
  const expiry = (purchase: PurchaseBalance) =>
    purchase.expiresAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const [first] = purchases
    .filter(
      (purchase) =>
        purchase.remaining > 0 && isBeforeExpiry(purchase.expiresAt, startsAt),
    )
    .sort(
      (a, b) =>
        expiry(a) - expiry(b) || a.createdAt.getTime() - b.createdAt.getTime(),
    );
  return first ?? null;
}

export function sumBalances(purchases: PurchaseBalance[]): ClientBalance {
  const total: ClientBalance = { remaining: 0, sessions: 0 };
  for (const purchase of purchases) {
    if (purchase.remaining === 0) continue;
    total.remaining += purchase.remaining;
    total.sessions += purchase.sessions;
  }
  return total;
}
