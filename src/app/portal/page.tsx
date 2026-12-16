import type { Metadata } from "next";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { InfoCard } from "@/components/portal/info-card";
import { PortalNav } from "@/components/portal/portal-nav";
import { WeekStrip } from "@/components/portal/week-strip";
import { WorkoutCard } from "@/components/portal/workout-card";
import { MonoLabel } from "@/components/ui/mono-label";
import { requireClient } from "@/lib/auth/session";
import { getPortalToday } from "@/data/queries";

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
  await requireClient();
  const today = await getPortalToday();

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <main className="stagger flex-1 px-[20px] pt-[28px] pb-[20px] [--rise:10px] [--stagger-step:50ms] [--stagger-time:420ms]">
        <div className="flex items-center justify-between">
          <div>
            <MonoLabel as="div" size="sm">
              {today.week}
            </MonoLabel>
            <div className="mt-[6px] text-[22px] font-bold">
              Morning, {today.clientName}
            </div>
          </div>
          <div className="flex items-center gap-[12px]">
            <SignOutButton />
            <div
              aria-hidden="true"
              className="flex size-[44px] items-center justify-center rounded-full border border-line bg-surface-2 font-bold text-accent"
            >
              {today.initials}
            </div>
          </div>
        </div>

        <WeekStrip days={today.weekDays} />
        <WorkoutCard workout={today.workout} />

        <div className="mt-[16px] grid grid-cols-2 gap-[12px]">
          <InfoCard label="Next session" linkText="Reschedule">
            <div className="mt-[8px] text-[16px] font-bold">
              {today.nextSession.date}
            </div>
            <div className="mt-[4px] text-[14px] text-muted">
              {today.nextSession.detail}
            </div>
          </InfoCard>
          <InfoCard label="Pack balance" linkText="Buy more">
            <div className="mt-[8px]">
              <span className="type-display text-[34px] font-black">
                {today.pack.left}
              </span>
              <span className="text-[14px] text-muted">
                {" "}
                of {today.pack.total} left
              </span>
            </div>
          </InfoCard>
        </div>
      </main>
      <PortalNav />
    </div>
  );
}
