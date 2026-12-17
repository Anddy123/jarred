import { useState } from "react";
import type { BookingDay } from "@/data/types";

/**
 * The day and time picked in a `TimeStep`. Survives `days` being re-read: a time
 * that has gone since is no longer picked.
 */
export function useTimeChoice<Day extends BookingDay>(days: Day[]) {
  const [dayId, setDayId] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);

  const day =
    days.find((item) => item.id === dayId) ??
    days.find((item) => item.slots.some((slot) => !slot.taken)) ??
    days[0];
  const slots: Day["slots"] = day.slots;
  const slot: Day["slots"][number] | undefined = slots.find(
    (item) => item.startsAt === startsAt && !item.taken,
  );

  return {
    day,
    slot,
    clearTime: () => setStartsAt(null),
    /** Spread onto `TimeStep`. */
    timeStep: {
      days,
      day,
      startsAt: slot?.startsAt ?? null,
      onSelectDay: (id: string) => {
        setDayId(id);
        setStartsAt(null);
      },
      onSelectTime: setStartsAt,
    },
  };
}
