import { z } from "zod";
import { availability as seedAvailability } from "./seed";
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
  dates: z.string().trim().min(1, "Enter the dates to block"),
  reason: z.string().trim().min(1, "Add a short reason"),
});

export const availabilitySaveSchema = z.object({
  days: z.array(dayHoursSchema).min(1),
  rules: z.array(ruleSchema).min(1),
  timeOff: z.array(timeOffSchema),
});

export type AvailabilitySavePayload = z.infer<typeof availabilitySaveSchema>;

// The "Minimum notice" rule's value (e.g. "12 hours") is the authoritative
// source for the integer cutoff the slot engine (buildBookingDays) uses. This
// is the link that makes a saved rule change the slots clients can book.
const MINIMUM_NOTICE_LABEL = "Minimum notice";

export function parseMinimumNoticeHours(rules: Availability["rules"]): number {
  const rule = rules.find(
    (candidate) => candidate.label === MINIMUM_NOTICE_LABEL,
  );
  const match = rule?.value.match(/(\d+)/);
  if (!match) {
    throw new Error(`Missing or unparseable "${MINIMUM_NOTICE_LABEL}" rule`);
  }
  return Number(match[1]);
}

export interface AvailabilityWrite {
  availability: {
    days: Availability["days"];
    rules: Availability["rules"];
    minimumNoticeHours: number;
  };
  timeOff: { dates: string; reason: string; sort: number }[];
}

// Turns a validated payload into the pieces queries.ts reads back: the
// availability row's editable columns (with min-notice derived from the rule
// so the slot engine honours it) and the ordered time_off rows.
export function toAvailabilityWrite(
  payload: AvailabilitySavePayload,
): AvailabilityWrite {
  return {
    availability: {
      days: payload.days,
      rules: payload.rules,
      minimumNoticeHours: parseMinimumNoticeHours(payload.rules),
    },
    timeOff: payload.timeOff.map((entry, index) => ({
      dates: entry.dates.trim(),
      reason: entry.reason.trim(),
      sort: index,
    })),
  };
}
