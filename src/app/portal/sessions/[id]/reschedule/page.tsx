import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { rescheduleMySession } from "@/app/portal/sessions/actions";
import { ReschedulePicker } from "@/components/book/reschedule-picker";
import { PortalNav } from "@/components/portal/portal-nav";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MonoLabel } from "@/components/ui/mono-label";
import { canClientReschedule } from "@/data/booking/cancel-window";
import { beforeExpiry, markTaken } from "@/data/booking/credit-rules";
import { getClientSession } from "@/data/booking/sessions";
import { clientForSessionUser } from "@/data/clients";
import {
  getBookingDays,
  getCancellationHours,
  getSiteContent,
} from "@/data/queries";
import { requireClient } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Reschedule a session",
  robots: { index: false, follow: false },
};

// Auth-gated, and the open times must be current.
export const instant = false;

export default async function ReschedulePage({
  params,
}: PageProps<"/portal/sessions/[id]/reschedule">) {
  const user = await requireClient();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const client = await clientForSessionUser(user);
  // Only the client's own booking: someone else's id reads as not there.
  const session = client && (await getClientSession(client.id, id.data));
  if (!session) notFound();

  const [site, lateCancelHours] = await Promise.all([
    getSiteContent(),
    getCancellationHours(),
  ]);
  const startsAt = new Date(session.startsAt);
  const currentLabel = `${session.dayLabel} at ${session.timeLabel}`;
  const movable = canClientReschedule(startsAt, new Date(), lateCancelHours);
  const days = movable
    ? beforeExpiry(
        markTaken(
          (await getBookingDays([session.minutes], session.id))[
            session.minutes
          ],
          session.startsAt,
        ),
        session.expiresAt ? new Date(session.expiresAt) : null,
      )
    : null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <main className="flex-1 px-[20px] pt-[28px] pb-[20px]">
        <MonoLabel as="div" size="sm" className="mb-[12px]">
          Reschedule · {session.serviceName}
        </MonoLabel>
        {days ? (
          <ReschedulePicker
            bookingId={session.id}
            days={days}
            currentLabel={currentLabel}
            instagram={site.instagram}
            move={rescheduleMySession}
            back={{ href: "/portal", label: "Back to your portal" }}
            note={`Free rescheduling up to ${lateCancelHours} hours before your session. It keeps the same session from your balance.`}
          />
        ) : (
          <Card variant="panel" className="p-[20px]">
            <h1 className="type-display text-[38px] font-extrabold">
              Too late to move
            </h1>
            <p className="mt-[10px] text-[15px] leading-[1.5] text-muted">
              {currentLabel} is less than {lateCancelHours} hours away, inside
              the late-cancel window, so it can&apos;t be moved. Message your
              coach if something has come up.
            </p>
            <ButtonLink href="/portal" className="mt-[20px]">
              Back to your portal
            </ButtonLink>
          </Card>
        )}
      </main>
      <PortalNav current="Today" />
    </div>
  );
}
