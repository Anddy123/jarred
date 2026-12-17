"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { bookSession } from "@/app/portal/book/actions";
import { Booked } from "@/components/book/confirmation-step";
import { TimeStep } from "@/components/book/time-step";
import { useTimeChoice } from "@/components/book/use-time-choice";
import { Button } from "@/components/ui/button";
import type { CreditDay } from "@/data/booking/credit-rules";
import type { ClientSession } from "@/data/booking/sessions";

interface SessionPickerProps {
  days: CreditDay[];
  instagram: string;
  cancellationHours: number;
  onBooked: (booking: ClientSession) => void;
}

/**
 * Picks a time and books it, then shows the booking. `children` is shown when
 * there is nothing to pick from. The booking is kept here because the page
 * re-renders after it, and by then that may have been the last session.
 */
export function SessionBooking({
  days,
  children,
  ...rest
}: Omit<SessionPickerProps, "days" | "onBooked"> & {
  /** Null when the client can't book. */
  days: CreditDay[] | null;
  children: ReactNode;
}) {
  const [booking, setBooking] = useState<ClientSession | null>(null);

  // Next.js keeps a page's state after you leave it. Coming back is to book
  // another session, not to see this one again.
  useLayoutEffect(() => () => setBooking(null), []);

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        {booking ? (
          <Booked view={{ ...booking, uid: booking.id }} />
        ) : days ? (
          <SessionPicker days={days} onBooked={setBooking} {...rest} />
        ) : (
          children
        )}
      </MotionConfig>
    </LazyMotion>
  );
}

function SessionPicker({
  days,
  instagram,
  cancellationHours,
  onBooked,
}: SessionPickerProps) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { day, slot, clearTime, timeStep } = useTimeChoice(days);
  const anyOpen = days.some((item) => item.slots.some((time) => !time.taken));

  async function book() {
    if (!slot || sending) return;
    setSending(true);
    setError(null);
    try {
      const result = await bookSession({ startsAt: slot.startsAt });
      if (result.ok) {
        onBooked(result.booking);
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
            {slot
              ? `Uses 1 session: ${slot.spends}`
              : "Pick one to use a session you already have."}
          </div>
          <Button
            className="mt-[16px] w-full"
            disabled={!slot || sending}
            aria-busy={sending}
            onClick={book}
          >
            {sending ? "Booking…" : "Book session"}
          </Button>
          <p className="mt-[16px] text-[13px] leading-[1.5] text-faint">
            Free rescheduling up to {cancellationHours} hours before your
            session.
          </p>
        </div>
      )}
    </>
  );
}
