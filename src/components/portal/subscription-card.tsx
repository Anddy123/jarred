import { MonoLabel } from "@/components/ui/mono-label";
import { formatSessionTime } from "@/data/schedule";
import type { ClientSubscription } from "@/data/subscriptions";
import { ManageSubscription } from "./manage-subscription";

function statusLine({
  status,
  currentPeriodEnd,
  cancelAtPeriodEnd,
}: ClientSubscription): string {
  if (status !== "active" && status !== "trialing") {
    return "Payment needed. Check your card.";
  }
  const date = currentPeriodEnd && formatSessionTime(currentPeriodEnd).day;
  if (!date) return "Active";
  return cancelAtPeriodEnd ? `Ends ${date}` : `Renews ${date}`;
}

/** A live subscription and the way to Stripe's Billing Portal. */
export function SubscriptionCard({
  subscription,
}: {
  subscription: ClientSubscription;
}) {
  return (
    <section
      aria-label="Subscription"
      className="mt-[12px] border border-line p-[16px]"
    >
      <MonoLabel as="div" size="sm">
        Subscription
      </MonoLabel>
      <div className="mt-[8px] text-[16px] font-bold">
        {statusLine(subscription)}
      </div>
      <ManageSubscription />
    </section>
  );
}
