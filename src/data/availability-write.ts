import { z } from "zod";
import { availability as seedAvailability } from "./seed";
import { parseTimeOffDates, type DateRange } from "./time-off";
import type { Availability } from "./types";

// Pure, DB-free write logic for the availability admin screen: a strict schema
// validating the coach's edits and a transform into the rows queries.ts reads
// back. Kept free of `server-only`/Drizzle so it unit-tests like schedule.ts.

// The booking rules are a fixed set with fixed option lists (see seed.ts). We
// validate each submitted rule against its known label + allowed options so a
// tampered client can't set an out-of-range value. The option lists are the
// source of truth, taken from the seeded rules.
const RULE_OPTIONS: Record<string, readonly string[]> = Object.fromEntries(
  seedAvailability.rules.map((rule) => [rule.label, rule.options]),
);

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const timeString = z.string().regex(TIME_RE, "Use HH:MM 24-hour time");

const blockSchema = z
  .object({ from: timeString, to: timeString })
  .refine((block) => block.from < block.to, {
    message: "End time must be after start time",
    path: ["to"],
  });

const dayHoursSchema = z.object({
  name: z.string().min(1),
  on: z.boolean(),
  // Blocks are kept even when a day is off, so toggling back on restores them.
  blocks: z.array(blockSchema).min(1),
});

const ruleSchema = z
  .object({
    label: z.string().min(1),
    options: z.array(z.string().min(1)).min(1),
    value: z.string().min(1),
  })
  // The label must be a known rule and the value one of its real options, so a
  // tampered client can't invent a rule or set an out-of-range value.
  .refine((rule) => RULE_OPTIONS[rule.label]?.includes(rule.value) ?? false, {
    message: "Unknown booking rule or value outside its allowed options",
    path: ["value"],
  });

const timeOffSchema = z.object({
  dates: z
    .string()
    .trim()
    .min(1, "Enter the dates to block")
    .max(60, "Keep the dates short, like Dec 24 – Dec 26")
    .refine((text) => parseTimeOffDates(text, new Date()) !== null, {
      error: (issue) =>
        `Can't read the time off dates "${issue.input}". Write them like Dec 24 – Dec 26.`,
    }),
  reason: z.string().trim().min(1, "Add a short reason"),
});

export const availabilitySaveSchema = z.object({
  days: z.array(dayHoursSchema).min(1),
  // Every rule must be there: the slot engine needs all of them.
  rules: z
    .array(ruleSchema)
    .refine(
      (rules) =>
        Object.keys(RULE_OPTIONS).every((label) =>
          rules.some((rule) => rule.label === label),
        ),
      "Some booking rules are missing",
    ),
  timeOff: z.array(timeOffSchema),
});

export type AvailabilitySavePayload = z.infer<typeof availabilitySaveSchema>;

export interface AvailabilityWrite {
  availability: Pick<Availability, "days" | "rules">;
  timeOff: (DateRange & { dates: string; reason: string; sort: number })[];
}

/**
 * Turns a validated payload into rows. Dates without a year are read relative to
 * `now`, so an entry that was already saved keeps the range it was saved with
 * (`stored`, keyed by its text). Otherwise saving in January would move last
 * December's holiday to next December.
 */
export function toAvailabilityWrite(
  payload: AvailabilitySavePayload,
  now: Date,
  stored: ReadonlyMap<string, DateRange> = new Map(),
): AvailabilityWrite {
  return {
    availability: { days: payload.days, rules: payload.rules },
    timeOff: payload.timeOff.map((entry, sort) => {
      const range =
        stored.get(entry.dates) ?? parseTimeOffDates(entry.dates, now);
      if (!range) throw new Error(`Unreadable time off dates: ${entry.dates}`);
      return { dates: entry.dates, reason: entry.reason, sort, ...range };
    }),
  };
}
