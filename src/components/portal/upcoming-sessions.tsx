"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import type { CancelOutcome } from "@/data/booking/cancel-window";
import type { ClientSession } from "@/data/booking/sessions";
import { CancelSessionDialog } from "./cancel-session-dialog";

export interface UpcomingSession extends ClientSession {
  /** What cancelling now would do, decided on the server. */
  outcome: CancelOutcome;
  /** Moving it is offered only before the late-cancel window. */
  canReschedule: boolean;
}

const doneText: Record<CancelOutcome, string> = {
  "credit-back": "The session is back on your balance.",
  "credit-used": "It counts as used.",
  "slot-only": "The time is open again.",
};

/** Everything the client has booked, soonest first, to move or cancel. */
export function UpcomingSessions({
  sessions,
  lateCancelHours,
  policy,
}: {
  sessions: UpcomingSession[];
  lateCancelHours: number;
  /** The coach's cancellation policy, hours filled in. */
  policy: string;
}) {
  const router = useRouter();
  // The session outlives `open`, so the dialog keeps its text while it closes.
  const [asked, setAsked] = useState<{ session: UpcomingSession; n: number }>();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  function ask(session: UpcomingSession, opener: HTMLElement) {
    openerRef.current = opener;
    setAsked((last) => ({ session, n: (last?.n ?? 0) + 1 }));
    setNotice("");
    setOpen(true);
  }

  if (sessions.length === 0 && !notice) return null;

  return (
    <section
      aria-label="Upcoming sessions"
      className="mt-[12px] border border-line p-[16px]"
    >
      <MonoLabel as="div" size="sm">
        Upcoming sessions
      </MonoLabel>
      <p
        ref={noticeRef}
        role="status"
        tabIndex={-1}
        className="mt-[8px] text-[14px] text-success empty:hidden"
      >
        {notice}
      </p>
      <ul className="mt-[8px] flex flex-col">
        {sessions.map((session) => {
          const when = `${session.dayLabel} at ${session.timeLabel}`;
          return (
            <li
              key={session.id}
              className="border-b border-line py-[12px] last:border-b-0 last:pb-0"
            >
              <div className="text-[16px] font-bold">
                {session.dayLabel} · {session.timeLabel}
              </div>
              <div className="mt-[4px] text-[14px] text-muted">
                {session.serviceName} · {session.minutes} min · {session.where}
              </div>
              <div className="mt-[10px] flex gap-[20px]">
                {session.canReschedule && (
                  <ButtonLink
                    href={`/portal/sessions/${session.id}/reschedule`}
                    variant="link"
                    size="none"
                    className="py-[6px] text-[14px]"
                    aria-label={`Reschedule ${when}`}
                  >
                    Reschedule
                  </ButtonLink>
                )}
                <Button
                  variant="link"
                  size="none"
                  className="py-[6px] text-[14px] text-muted"
                  aria-haspopup="dialog"
                  aria-label={`Cancel ${when}`}
                  onClick={(event) => ask(session, event.currentTarget)}
                >
                  Cancel
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {sessions.length > 0 && (
        <p className="mt-[12px] text-[13px] leading-[1.5] text-faint">
          {policy}
        </p>
      )}
      {asked && (
        <CancelSessionDialog
          key={asked.n}
          session={asked.session}
          lateCancelHours={lateCancelHours}
          open={open}
          onOpenChange={setOpen}
          finalFocus={() => openerRef.current}
          onCancelled={({ outcome, alreadyCancelled }) => {
            openerRef.current = noticeRef.current;
            const { dayLabel, timeLabel } = asked.session;
            setNotice(
              alreadyCancelled
                ? `${dayLabel} at ${timeLabel} was already cancelled.`
                : `Cancelled ${dayLabel} at ${timeLabel}. ${doneText[outcome]}`,
            );
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
