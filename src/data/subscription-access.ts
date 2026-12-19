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
    case "canceled":
      // Cancelled at once: the client keeps what they already paid for (#8).
      // paidThroughOf leaves an unpaid period out when payment ended it.
      return stillPaidFor;
    default:
      return false;
  }
}

/**
 * The end of the time the client has paid for, from Stripe's current period.
 * Stripe starts a new period before collecting for it, so when that payment
 * fails (past_due, or cancelled for a failed or disputed payment) only the
 * time up to its start was paid for.
 */
export function paidThroughOf({
  status,
  start,
  end,
  cancellationReason,
}: {
  status: string;
  start: Date;
  end: Date;
  cancellationReason: string | null;
}): Date {
  if (status === "past_due") return start;
  if (
    status === "canceled" &&
    (cancellationReason === "payment_failed" ||
      cancellationReason === "payment_disputed")
  ) {
    return start;
  }
  return end;
}
