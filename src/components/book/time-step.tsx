import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { MonoLabel } from "@/components/ui/mono-label";
import type { BookingDay } from "@/data/types";
import { cn } from "@/lib/utils";
import { StaggerItem, StepHeading } from "./step-motion";

const option =
  "press w-full rounded-[2px] border border-line bg-bg text-text data-pressed:border-accent data-pressed:bg-accent data-pressed:text-bg";

export function TimeStep({
  days,
  day,
  startsAt,
  onSelectDay,
  onSelectTime,
}: {
  days: BookingDay[];
  day: BookingDay;
  startsAt: string | null;
  onSelectDay: (id: string) => void;
  onSelectTime: (startsAt: string) => void;
}) {
  return (
    <>
      <StepHeading
        animated
        title="Pick a time"
        intro="All times Arizona time (MST). Early slots fill first in summer."
      />
      <MonoLabel as="div" className="mb-[12px]">
        {day.month}
      </MonoLabel>
      <ToggleGroup
        aria-label="Day"
        deselectable={false}
        value={[day.id]}
        onValueChange={([id]) => onSelectDay(id)}
        className="grid grid-cols-7 gap-[8px]"
      >
        {days.map((item, index) => (
          <StaggerItem key={item.id} animated index={index}>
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
        Available on {day.label}
      </MonoLabel>
      <ToggleGroup
        aria-label={`Times on ${day.label}`}
        deselectable={false}
        value={startsAt ? [startsAt] : []}
        onValueChange={([next]) => onSelectTime(next)}
        className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-[8px]"
      >
        {day.slots.map((slot, index) => (
          <StaggerItem key={slot.label} animated index={index}>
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
