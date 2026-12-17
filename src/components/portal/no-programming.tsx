import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MonoLabel } from "@/components/ui/mono-label";
import type { ClientSubscription } from "@/data/subscriptions";

/** Stands in for the week and workout when a client has no access to them. */
export function NoProgramming({
  subscription,
}: {
  subscription: ClientSubscription | null;
}) {
  // Still on Stripe's books, so the fix is there and not a second subscription.
  const paused = subscription?.live === true;
  const { title, text } = paused
    ? {
        title: "Programming paused",
        text: "Your workouts come back as soon as your subscription is paid up. Use Manage subscription below to check your card.",
      }
    : {
        title: subscription ? "Programming ended" : "No programming yet",
        text: "Weekly workouts here are part of online coaching.",
      };

  return (
    <Card variant="panel" className="mt-[24px] p-[20px]">
      <MonoLabel as="div" size="sm">
        Programming
      </MonoLabel>
      <h1 className="mt-[10px] type-display text-[38px] font-extrabold">
        {title}
      </h1>
      <p className="mt-[10px] text-[15px] leading-[1.5] text-muted">{text}</p>
      {!paused && (
        <ButtonLink href="/book" className="mt-[20px]">
          Start online coaching
        </ButtonLink>
      )}
    </Card>
  );
}
