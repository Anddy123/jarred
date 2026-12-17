export interface SubscriptionState {
  /** Stripe's status, stored as sent, so it may be one we don't know yet. */
  status: string;
  /** The end of the last period that was paid for. Null until Stripe says. */
  paidThrough: Date | null;
  cancelAtPeriodEnd: boolean;
}

/** The one rule for who sees portal programming. */
export function hasProgrammingAccess(
  subscription: SubscriptionState | null,
  now: Date,
): boolean {
  if (!subscription) return false;
  const { status, paidThrough, cancelAtPeriodEnd } = subscription;
  const stillPaidFor = paidThrough !== null && now < paidThrough;
  switch (status) {
    case "active":
    case "trialing":
      // While it renews, a late event must not lock out a paying client.
      return !cancelAtPeriodEnd || stillPaidFor;
    case "past_due":
      return stillPaidFor;
    default:
      return false;
  }
}
