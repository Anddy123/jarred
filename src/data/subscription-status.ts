import { formatSessionTime } from "./schedule";
import type { ClientSubscription } from "./subscriptions";

/** A subscription in a couple of words, for the coach. */
export function subscriptionLabel({
  status,
  currentPeriodEnd,
  cancelAtPeriodEnd,
}: Pick<
  ClientSubscription,
  "status" | "currentPeriodEnd" | "cancelAtPeriodEnd"
>): string {
  switch (status) {
    case "active":
    case "trialing":
      if (cancelAtPeriodEnd) {
        return currentPeriodEnd
          ? `Ends ${formatSessionTime(currentPeriodEnd).day}`
          : "Ending";
      }
      return status === "active" ? "Active" : "Trial";
    case "past_due":
    case "unpaid":
      return "Payment overdue";
    case "paused":
      return "Paused";
    case "canceled":
      return "Ended";
    case "incomplete":
    case "incomplete_expired":
      return "Not started";
    default:
      return status.replaceAll("_", " ");
  }
}
