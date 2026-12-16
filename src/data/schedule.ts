import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { bookedSlots, minimumNoticeHours, slotTimes } from "./seed";
import type { BookingDay } from "./types";

const TIME_ZONE = "America/Phoenix";

export function buildBookingDays(now: Date, count = 7): BookingDay[] {
  const today = new TZDate(now, TIME_ZONE);
  const cutoff = now.getTime() + minimumNoticeHours * 60 * 60 * 1000;

  return Array.from({ length: count }, (_, offset) => {
    const date = addDays(today, offset);
    const booked = bookedSlots[date.getDay()];

    return {
      id: format(date, "yyyy-MM-dd"),
      weekday: format(date, "EEE"),
      day: date.getDate(),
      label: format(date, "EEE, MMM d"),
      month: format(date, "MMMM yyyy"),
      slots: slotTimes.map((time, index) => {
        const [hours, minutes] = time.split(":").map(Number);
        const start = new TZDate(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          hours,
          minutes,
          TIME_ZONE,
        );
        return {
          label: format(start, "h:mm a"),
          startsAt: new Date(start.getTime()).toISOString(),
          taken: booked.includes(index) || start.getTime() < cutoff,
        };
      }),
    };
  });
}

export function nextWeekday(now: Date, weekday: number): string {
  const today = new TZDate(now, TIME_ZONE);
  const daysAhead = (weekday - today.getDay() + 7) % 7 || 7;
  return format(addDays(today, daysAhead), "EEE, MMM d");
}
