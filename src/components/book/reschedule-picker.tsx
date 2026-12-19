"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { BookingDay } from "@/data/types";
import { TimeStep } from "./time-step";
import { useTimeChoice } from "./use-time-choice";

type MoveResult = { ok: true } | { ok: false; error: string };

interface ReschedulePickerProps {
  bookingId: string;
  /** Open times, with the session's own time already left out. */
  days: BookingDay[];
  /** "Thu, Dec 17 at 5:30 AM". */
  currentLabel: string;
  instagram: string;
  /** A server action: the portal's for a client, the admin one for the coach. */
  move: (input: { bookingId: string; startsAt: string }) => Promise<MoveResult>;
  back: { href: "/portal" | "/admin/bookings"; label: string };
  /** Under the button, for the client: the policy. */
  note?: string;
}

/** Picks a new time for a booked session and moves it there. */
export function ReschedulePicker(props: ReschedulePickerProps) {
  const [moved, setMoved] = useState<string | null>(null);
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        {moved ? (
          <Card variant="panel" className="p-[20px]">
            <h1 className="type-display text-[38px] font-extrabold">
              Session moved
            </h1>
            <p
              role="status"
              className="mt-[10px] text-[15px] leading-[1.5] text-muted"
            >
              Now {moved}, Arizona time. It was {props.currentLabel}. An email
              with the new time is on its way.
            </p>
            <ButtonLink href={props.back.href} className="mt-[20px]">
              {props.back.label}
            </ButtonLink>
          </Card>
        ) : (
          <Picker {...props} onMoved={setMoved} />
        )}
      </MotionConfig>
    </LazyMotion>
  );
}

function Picker({
  bookingId,
  days,
  currentLabel,
  instagram,
  move,
  note,
  onMoved,
}: ReschedulePickerProps & { onMoved: (label: string) => void }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { day, slot, clearTime, timeStep } = useTimeChoice(days);
  const anyOpen = days.some((item) => item.slots.some((time) => !time.taken));

  async function submit() {
    if (!slot || sending) return;
    setSending(true);
    setError(null);
    try {
      const result = await move({ bookingId, startsAt: slot.startsAt });
      if (result.ok) {
        onMoved(`${day.label} at ${slot.label}`);
        return;
      }
      setError(result.error);
      clearTime();
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    }
    setSending(false);
  }

  return (
    <>
      <TimeStep {...timeStep} animated={false} instagram={instagram} />
      <p
        role="status"
        className="mt-[24px] text-[15px] text-warning empty:hidden"
      >
        {error}
      </p>
      {anyOpen && (
        <div className="mt-[28px] border-t border-line pt-[20px]">
          <div className="text-[16px] font-bold">
            {slot ? `${day.label} at ${slot.label}` : "No time picked yet"}
          </div>
          <div className="mt-[4px] text-[14px] text-muted">
            Now {currentLabel}
          </div>
          <Button
            className="mt-[16px] w-full"
            disabled={!slot || sending}
            aria-busy={sending}
            onClick={submit}
          >
            {sending ? "Moving…" : "Move session"}
          </Button>
          {note && (
            <p className="mt-[16px] text-[13px] leading-[1.5] text-faint">
              {note}
            </p>
          )}
        </div>
      )}
    </>
  );
}
