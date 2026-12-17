import type { Metadata } from "next";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { InfoCard } from "@/components/portal/info-card";
import { NoProgramming } from "@/components/portal/no-programming";
import { PortalNav } from "@/components/portal/portal-nav";
import { SubscriptionCard } from "@/components/portal/subscription-card";
import { UpcomingSessions } from "@/components/portal/upcoming-sessions";
import { WeekStrip } from "@/components/portal/week-strip";
import { WorkoutCard } from "@/components/portal/workout-card";
import { MonoLabel } from "@/components/ui/mono-label";
import { requireClient } from "@/lib/auth/session";
import { getClientBalance } from "@/data/booking/balance";
import {
  canClientReschedule,
  cancelOutcome,
} from "@/data/booking/cancel-window";
import { listUpcomingSessions } from "@/data/booking/sessions";
import { clientForSessionUser } from "@/data/clients";
import { fillCancellationHours } from "@/data/policy-copy";
import {
  getCancellationHours,
  getPortalToday,
  getSiteContent,
} from "@/data/queries";
import { hasProgrammingAccess } from "@/data/subscription-access";
import { getClientSubscription } from "@/data/subscriptions";
import { firstName, initials } from "@/lib/person-name";

export const metadata: Metadata = {
  title: "Client portal — today",
  robots: { index: false, follow: false },
};

// Auth-gated: reads the session cookie (requireClient), so it can't be
// prerendered. `instant = false` allows this segment to block. See the Next
// docs: route-segment-config/instant.
export const instant = false;

export default async function PortalPage() {
  // Authenticated clients only; signed-out visitors are redirected to /login.
  const user = await requireClient();
  const now = new Date();
  const [today, client, lateCancelHours, site] = await Promise.all([
    getPortalToday(),
    clientForSessionUser(user),
    getCancellationHours(),
    getSiteContent(),
  ]);
  const [balance, booked, subscription] = client
    ? await Promise.all([
        getClientBalance(client.id, now),
        listUpcomingSessions(client.id, now),
        getClientSubscription(client.id, now),
      ])
    : [null, [], null];
  // What cancelling or moving would do now. The server decides again on submit.
  const upcoming = booked.map((session) => {
    const startsAt = new Date(session.startsAt);
    return {
      ...session,
      outcome: cancelOutcome(
        { startsAt, paid: session.paid },
        now,
        lateCancelHours,
      ),
      canReschedule: canClientReschedule(startsAt, now, lateCancelHours),
    };
  });
  const [next] = upcoming;
  const name = firstName(client?.name ?? null);
  const hasProgramming = hasProgrammingAccess(subscription, now);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <main className="stagger flex-1 px-[20px] pt-[28px] pb-[20px] [--rise:10px] [--stagger-step:50ms] [--stagger-time:420ms]">
        <div className="flex items-center justify-between">
          <div>
            <MonoLabel as="div" size="sm">
              {hasProgramming ? today.week : "Client portal"}
            </MonoLabel>
            <div className="mt-[6px] text-[22px] font-bold">
              Morning{name && `, ${name}`}
            </div>
          </div>
          <div className="flex items-center gap-[12px]">
            <SignOutButton />
            <div
              aria-hidden="true"
              className="flex size-[44px] items-center justify-center rounded-full border border-line bg-surface-2 font-bold text-accent"
            >
              {initials(client?.name ?? null, user.email ?? "")}
            </div>
          </div>
        </div>

        {hasProgramming ? (
          <>
            <WeekStrip days={today.weekDays} />
            <WorkoutCard workout={today.workout} />
          </>
        ) : (
          <NoProgramming subscription={subscription} />
        )}

        <div className="mt-[16px] grid grid-cols-2 gap-[12px]">
          <InfoCard
            label="Next session"
            linkText={
              next?.canReschedule
                ? "Reschedule"
                : next
                  ? "Book another"
                  : "Book a session"
            }
            href={
              next?.canReschedule
                ? `/portal/sessions/${next.id}/reschedule`
                : "/portal/book"
            }
          >
            <div className="mt-[8px] text-[16px] font-bold">
              {next ? next.dayLabel : "Nothing booked"}
            </div>
            <div className="mt-[4px] text-[14px] text-muted">
              {next
                ? `${next.timeLabel} · ${next.where}`
                : "Your next session shows up here."}
            </div>
          </InfoCard>
          {balance?.remaining ? (
            <InfoCard label="Pack balance" linkText="Buy more">
              <div className="mt-[8px]">
                <span className="type-display text-[34px] font-black">
                  {balance.remaining}
                </span>
                <span className="text-[14px] text-muted">
                  {" "}
                  of {balance.sessions} left
                </span>
              </div>
            </InfoCard>
          ) : (
            <InfoCard label="Pack balance" linkText="Buy a pack">
              <div className="mt-[8px] text-[16px] font-bold">
                No sessions left
              </div>
              <div className="mt-[4px] text-[14px] text-muted">
                Buy a pack to book more.
              </div>
            </InfoCard>
          )}
        </div>
        <UpcomingSessions
          sessions={upcoming}
          lateCancelHours={lateCancelHours}
          policy={fillCancellationHours(
            site.cancellationPolicy,
            lateCancelHours,
          )}
        />
        {subscription?.live && <SubscriptionCard subscription={subscription} />}
      </main>
      <PortalNav current="Today" />
    </div>
  );
}
