import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import type { DateRange } from "./time-off";
import { TIME_ZONE } from "./time-zone";
import type { Availability, BookingDay, BookingSlot } from "./types";

// The one availability engine. /book, the homepage, the portal and the checks
// made while writing a booking all call it, so what is offered and what is
// accepted can't drift apart. Pure: callers pass the clock and the bookings.

const START_STEP_MINUTES = 30;
const MINUTE = 60_000;

export interface ScheduleRules {
  minimumNoticeHours: number;
  horizonDays: number;
  bufferMinutes: number;
  maxPerDay: number;
  lateCancelHours: number;
}

export interface BusyRange {
  startsAt: Date;
  endsAt: Date;
}

/** What the coach has set up, before knowing the clock or the session length. */
export interface Schedule {
  days: Availability["days"];
  rules: ScheduleRules;
  timeOff: DateRange[];
}

export interface CalendarInput extends Schedule {
  now: Date;
  /** Session length. */
  minutes: number;
  /** Live bookings: confirmed, or pending with a hold that hasn't lapsed. */
  busy: BusyRange[];
}

/** Reads the admin screen's labelled rules ("Book up to": "4 weeks"). */
export function parseScheduleRules(
  rules: Availability["rules"],
): ScheduleRules {
  const number = (label: string) => {
    const value = rules.find((rule) => rule.label === label)?.value;
    const match = value === "None" ? ["0"] : value?.match(/\d+/);
    if (!match) throw new Error(`Missing or unparseable "${label}" rule`);
    return Number(match[0]);
  };
  return {
    minimumNoticeHours: number("Minimum notice"),
    horizonDays: number("Book up to") * 7,
    bufferMinutes: number("Buffer between sessions"),
    maxPerDay: number("Max sessions per day"),
    lateCancelHours: number("Late-cancel window"),
  };
}

const dateId = (date: Date) =>
  format(new TZDate(date, TIME_ZONE), "yyyy-MM-dd");

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

function candidateStarts(
  blocks: { from: string; to: string }[],
  sessionMinutes: number,
): number[] {
  const starts = new Set<number>();
  for (const block of blocks) {
    const last = toMinutes(block.to) - sessionMinutes;
    for (let at = toMinutes(block.from); at <= last; at += START_STEP_MINUTES) {
      starts.add(at);
    }
  }
  return [...starts].sort((a, b) => a - b);
}

function daySlots(input: CalendarInput, date: TZDate): BookingSlot[] {
  const { now, minutes, days, rules, timeOff, busy } = input;
  const id = dateId(date);
  const hours = days.find((day) => day.name === format(date, "EEEE"));
  if (!hours?.on) return [];
  if (timeOff.some((off) => off.startsOn <= id && id <= off.endsOn)) return [];

  const cutoff = now.getTime() + rules.minimumNoticeHours * 60 * MINUTE;
  const buffer = rules.bufferMinutes * MINUTE;
  const full =
    busy.filter((booking) => dateId(booking.startsAt) === id).length >=
    rules.maxPerDay;

  return candidateStarts(hours.blocks, minutes).map((at) => {
    const local = new TZDate(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      0,
      at,
      TIME_ZONE,
    );
    const start = local.getTime();
    const end = start + minutes * MINUTE;
    const clashes = busy.some(
      (booking) =>
        start < booking.endsAt.getTime() + buffer &&
        end + buffer > booking.startsAt.getTime(),
    );
    return {
      label: format(local, "h:mm a"),
      startsAt: new Date(start).toISOString(),
      taken: full || clashes || start < cutoff,
    };
  });
}

/** Every day the coach takes bookings for, starting today in Phoenix. */
export function buildBookingDays(input: CalendarInput): BookingDay[] {
  const today = new TZDate(input.now, TIME_ZONE);
  return Array.from({ length: input.rules.horizonDays }, (_, offset) => {
    const date = addDays(today, offset);
    return {
      id: dateId(date),
      weekday: format(date, "EEE"),
      day: date.getDate(),
      label: format(date, "EEE, MMM d"),
      month: format(date, "MMMM yyyy"),
      slots: daySlots(input, date),
    };
  });
}

/** Whether `startsAt` is a start the engine would offer right now. */
export function isSlotOpen(input: CalendarInput, startsAt: Date): boolean {
  const iso = startsAt.toISOString();
  return buildBookingDays(input).some((day) =>
    day.slots.some((slot) => slot.startsAt === iso && !slot.taken),
  );
}

/** "Thu, Dec 17" and "5:30 AM", in Phoenix. */
export function formatSessionTime(startsAt: Date): {
  day: string;
  time: string;
} {
  const local = new TZDate(startsAt, TIME_ZONE);
  return { day: format(local, "EEE, MMM d"), time: format(local, "h:mm a") };
}

export function nextWeekday(now: Date, weekday: number): string {
  const today = new TZDate(now, TIME_ZONE);
  const daysAhead = (weekday - today.getDay() + 7) % 7 || 7;
  return format(addDays(today, daysAhead), "EEE, MMM d");
}
