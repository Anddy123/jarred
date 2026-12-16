import { MonoLabel } from "@/components/ui/mono-label";
import type { PortalToday, WeekDayStatus } from "@/data/types";
import { cn } from "@/lib/utils";

const dots: Record<WeekDayStatus, string> = {
  done: "bg-accent",
  today: "bg-text",
  session: "bg-line-hover",
  plan: "bg-line-hover",
  rest: "bg-transparent",
};

export function WeekStrip({ days }: { days: PortalToday["weekDays"] }) {
  return (
    <div className="mt-[24px] grid grid-cols-7 gap-[6px]">
      {days.map(({ day, status }, index) => (
        <div
          key={index}
          className={cn(
            "flex flex-col items-center gap-[8px] rounded-[2px] border py-[10px]",
            status === "today" ? "border-accent" : "border-line",
          )}
        >
          <MonoLabel size="sm">{day}</MonoLabel>
          <span
            aria-hidden="true"
            className={cn("size-[8px] rounded-full", dots[status])}
          />
        </div>
      ))}
    </div>
  );
}
