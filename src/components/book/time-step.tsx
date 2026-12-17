import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { Button } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import type { BookingDay } from "@/data/types";
import { cn } from "@/lib/utils";
import { StaggerItem, StepHeading } from "./step-motion";

const option =
  "press w-full rounded-[2px] border border-line bg-bg text-text data-pressed:border-accent data-pressed:bg-accent data-pressed:text-bg";

const DAYS_PER_PAGE = 7;

export function TimeStep({
  animated = true,
  days,
  day,
  startsAt,
  instagram,
  onSelectDay,
  onSelectTime,
}: {
  /** False when this is the first thing on the page. */
  animated?: boolean;
  days: BookingDay[];
  day: BookingDay;
  startsAt: string | null;
  /** The coach's handle, for when there is nothing to book. */
  instagram: string;
  onSelectDay: (id: string) => void;
  onSelectTime: (startsAt: string) => void;
}) {
  if (!days.some((item) => item.slots.some((slot) => !slot.taken))) {
    return <FullyBooked animated={animated} instagram={instagram} />;
  }

  // The week on screen is the one holding the selected day.
  const weekStart =
    Math.floor(days.indexOf(day) / DAYS_PER_PAGE) * DAYS_PER_PAGE;
  const week = days.slice(weekStart, weekStart + DAYS_PER_PAGE);
  const goToWeek = (start: number) => {
    const next = days.slice(start, start + DAYS_PER_PAGE);
    const open = next.find((item) => item.slots.some((slot) => !slot.taken));
    onSelectDay((open ?? next[0]).id);
  };

  return (
    <>
      <StepHeading
        animated={animated}
        title="Pick a time"
        intro="All times Arizona time (MST). Early slots fill first in summer."
      />
      <div className="mb-[12px] flex items-center justify-between gap-[12px]">
        <MonoLabel as="div">{day.month}</MonoLabel>
        <div className="flex gap-[8px]">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous week"
            disabled={weekStart === 0}
            onClick={() => goToWeek(weekStart - DAYS_PER_PAGE)}
          >
            ←
          </Button>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next week"
            disabled={weekStart + DAYS_PER_PAGE >= days.length}
            onClick={() => goToWeek(weekStart + DAYS_PER_PAGE)}
          >
            →
          </Button>
        </div>
      </div>
      <ToggleGroup
        aria-label="Day"
        deselectable={false}
        value={[day.id]}
        onValueChange={([id]) => onSelectDay(id)}
        className="grid grid-cols-7 gap-[8px]"
      >
        {week.map((item, index) => (
          <StaggerItem key={item.id} animated={animated} index={index}>
            <Toggle
              value={item.id}
              aria-label={item.label}
              className={cn(
                option,
                "flex flex-col items-center gap-[6px] px-[4px] py-[14px]",
              )}
            >
              <span className="type-label">{item.weekday}</span>
              <span className="type-display text-[32px] font-extrabold">
                {item.day}
              </span>
            </Toggle>
          </StaggerItem>
        ))}
      </ToggleGroup>
      <MonoLabel as="div" className="mt-[36px] mb-[12px]" aria-live="polite">
        {day.slots.some((slot) => !slot.taken)
          ? `Available on ${day.label}`
          : `No open times on ${day.label}. Try another day.`}
      </MonoLabel>
      <ToggleGroup
        aria-label={`Times on ${day.label}`}
        deselectable={false}
        value={startsAt ? [startsAt] : []}
        onValueChange={([next]) => onSelectTime(next)}
        className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-[8px]"
      >
        {day.slots.map((slot, index) => (
          <StaggerItem key={slot.label} animated={animated} index={index}>
            <Toggle
              value={slot.startsAt}
              disabled={slot.taken}
              className={cn(
                option,
                "px-[8px] py-[16px] text-[15px] font-semibold data-disabled:cursor-not-allowed data-disabled:line-through data-disabled:opacity-35",
              )}
            >
              {slot.label}
            </Toggle>
          </StaggerItem>
        ))}
      </ToggleGroup>
    </>
  );
}

function FullyBooked({
  animated,
  instagram,
}: {
  animated: boolean;
  instagram: string;
}) {
  const handle = instagram.replace(/^@/, "");
  return (
    <>
      <StepHeading
        animated={animated}
        title="Fully booked"
        intro="Every time on the calendar is taken right now. New times open up every day, and cancellations show here right away."
      />
      <a
        href={`https://www.instagram.com/${encodeURIComponent(handle)}`}
        target="_blank"
        rel="noreferrer"
        className="press inline-block rounded-[2px] border border-line-strong px-[24px] py-[16px] font-semibold"
      >
        Message @{handle} to ask about a time
      </a>
    </>
  );
}
