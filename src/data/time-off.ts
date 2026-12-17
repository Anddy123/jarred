import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { TIME_ZONE } from "./time-zone.ts";

// Pure parser for the free-text time-off field ("Dec 24 – Dec 26"). Months are
// always words, so a date can never be read in the wrong day/month order.

export interface DateRange {
  /** Inclusive Phoenix calendar dates, yyyy-MM-dd. */
  startsOn: string;
  endsOn: string;
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const DATE = String.raw`([a-z]+)\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?`;
// The second half may leave out the month: "Dec 24 – 26".
const RANGE = new RegExp(
  String.raw`^${DATE}(?:\s*(?:–|—|-|\bto\b)\s*(?:([a-z]+)\.?\s+)?(\d{1,2})(?:,?\s+(\d{4}))?)?$`,
);

function monthNumber(word: string): number | null {
  if (word.length < 3) return null;
  const index = MONTHS.findIndex(
    (month) =>
      month.startsWith(word) || (word === "sept" && month === "september"),
  );
  return index === -1 ? null : index + 1;
}

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    return null;
  return date.toISOString().slice(0, 10);
}

/**
 * Null when the text isn't a date or a forward range. A missing year means the
 * first occurrence that hasn't ended yet, so "Jan 1" typed in December is next
 * year and "Dec 24 – Dec 26" typed on Dec 25 is now.
 */
export function parseTimeOffDates(text: string, now: Date): DateRange | null {
  const match = RANGE.exec(text.trim().toLowerCase().replace(/\s+/g, " "));
  if (!match) return null;

  const startMonth = monthNumber(match[1]);
  const startDay = Number(match[2]);
  const startYear = match[3] ? Number(match[3]) : null;
  const isRange = match[5] !== undefined;
  const endMonth = match[4] ? monthNumber(match[4]) : startMonth;
  const endDay = isRange ? Number(match[5]) : startDay;
  const endYear = match[6] ? Number(match[6]) : null;
  if (!startMonth || !endMonth) return null;

  const wraps =
    endMonth < startMonth || (endMonth === startMonth && endDay < startDay);
  // "Dec 26 – 24" is a typo, not a year-long holiday.
  if (wraps && endMonth === startMonth) return null;

  const today = format(new TZDate(now, TIME_ZONE), "yyyy-MM-dd");
  const thisYear = Number(today.slice(0, 4));
  const candidates =
    startYear !== null
      ? [startYear]
      : endYear !== null
        ? [wraps ? endYear - 1 : endYear]
        : [thisYear - 1, thisYear, thisYear + 1];

  for (const year of candidates) {
    const startsOn = isoDate(year, startMonth, startDay);
    const endsOn = isoDate(
      endYear ?? (wraps ? year + 1 : year),
      endMonth,
      endDay,
    );
    if (!startsOn || !endsOn || endsOn < startsOn) continue;
    if (candidates.length === 1 || endsOn >= today) return { startsOn, endsOn };
  }
  return null;
}
