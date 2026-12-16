import { Button, ButtonLink } from "@/components/ui/button";
import { StepHeading } from "./step-motion";

export function ConfirmationStep({
  serviceName,
  dayLabel,
  timeLabel,
  onAddToCalendar,
}: {
  serviceName: string;
  dayLabel: string;
  timeLabel: string;
  onAddToCalendar: () => void;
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
        intro={`${serviceName} · ${dayLabel} at ${timeLabel}. A confirmation and calendar invite are on the way to your inbox.`}
        className="mt-[28px] text-[clamp(56px,7vw,96px)]"
        introClassName="mb-0 max-w-[520px] text-[18px] leading-[1.6] text-text-2"
      />
      <div className="mt-[32px] flex flex-wrap gap-[12px]">
        <ButtonLink href="/portal" className="px-[24px] py-[16px]">
          Open your client portal →
        </ButtonLink>
        <Button
          variant="secondary"
          className="px-[24px] py-[16px]"
          onClick={onAddToCalendar}
        >
          Add to calendar
        </Button>
      </div>
    </div>
  );
}
