"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import type { Confirmation } from "@/data/booking/confirmation";
import { downloadCalendarFile } from "./calendar-file";
import { StepHeading } from "./step-motion";

export type ConfirmationView = Confirmation | { status: "unknown" };

const POLL_MS = 2_000;
const MAX_POLLS = 45;

const headingClass = "text-[clamp(56px,7vw,96px)]";
const introClass = "mb-0 max-w-[520px] text-[18px] leading-[1.6] text-text-2";

/** Re-reads the page until the webhook confirms. True once it has given up. */
function useRefreshWhile(active: boolean): boolean {
  const router = useRouter();
  const [polls, setPolls] = useState(0);
  const waiting = active && polls < MAX_POLLS;

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      router.refresh();
      setPolls((count) => count + 1);
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [waiting, polls, router]);

  return active && !waiting;
}

export function ConfirmationStep({ view }: { view: ConfirmationView }) {
  const gaveUp = useRefreshWhile(view.status === "processing");

  if (view.status === "confirmed") return <Booked view={view} />;

  const copy = {
    processing: {
      title: "Processing payment",
      intro: gaveUp
        ? "This is taking longer than usual. You can close this page: we'll email you as soon as your booking is confirmed."
        : "Hang tight. We're confirming your payment with Stripe, which usually takes a few seconds.",
    },
    "slot-lost": {
      title: "Payment received",
      intro:
        "That time was taken before your payment came through. Your session is still yours, and your coach will contact you to set a new time.",
    },
    closed: {
      title: "No longer booked",
      intro: "This booking isn't on the calendar. You can pick another time.",
    },
    unknown: {
      title: "Booking not found",
      intro: "Check the link you followed, or start a new booking.",
    },
  }[view.status];
  const canRebook = view.status === "closed" || view.status === "unknown";

  return (
    <div role="status" className="border border-line p-[clamp(28px,5vw,56px)]">
      <StepHeading
        key={view.status}
        animated
        title={copy.title}
        intro={copy.intro}
        className={headingClass}
        introClassName={introClass}
      />
      {canRebook && (
        <ButtonLink href="/book" className="mt-[32px] px-[24px] py-[16px]">
          Pick a time
        </ButtonLink>
      )}
    </div>
  );
}

export function Booked({
  view,
}: {
  view: Omit<Confirmation, "status" | "amountCents">;
}) {
  return (
    <div className="border border-accent p-[clamp(28px,5vw,56px)]">
      <div className="pop flex size-[56px] items-center justify-center rounded-full bg-accent">
        <svg
          aria-hidden="true"
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#0d0d0b"
          strokeWidth="3"
        >
          <path className="draw" d="M5 12l5 5L20 7" />
        </svg>
      </div>
      <StepHeading
        animated
        title="You're booked."
        intro={`${view.serviceName} · ${view.dayLabel} at ${view.timeLabel}. A confirmation and calendar invite are on the way to your inbox.`}
        className={`mt-[28px] ${headingClass}`}
        introClassName={introClass}
      />
      <div className="mt-[32px] flex flex-wrap gap-[12px]">
        <ButtonLink href="/portal" className="px-[24px] py-[16px]">
          Open your client portal →
        </ButtonLink>
        <Button
          variant="secondary"
          className="px-[24px] py-[16px]"
          onClick={() =>
            downloadCalendarFile({
              uid: view.uid,
              title: view.serviceName,
              location: view.where,
              startsAt: view.startsAt,
              minutes: view.minutes,
            })
          }
        >
          Add to calendar
        </Button>
      </div>
    </div>
  );
}
