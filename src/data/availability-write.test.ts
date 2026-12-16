import { describe, expect, test } from "vitest";
import { availability as seedAvailability } from "./seed";
import {
  availabilitySaveSchema,
  parseMinimumNoticeHours,
  toAvailabilityWrite,
} from "./availability-write";

// Pure, DB-free coverage of the availability write path: validation of the
// coach's edits and the transform into the rows queries.ts reads back. The
// behaviour these lock in is "what the coach saves is what clients see",
// including the min-notice rule driving the slot engine's cutoff.

const validPayload = {
  days: seedAvailability.days,
  rules: seedAvailability.rules,
  timeOff: seedAvailability.timeOff,
};

describe("availabilitySaveSchema", () => {
  test("accepts a well-formed payload", () => {
    const result = availabilitySaveSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
  });

  test("rejects a block whose end is not after its start", () => {
    const result = availabilitySaveSchema.safeParse({
      ...validPayload,
      days: [
        { name: "Monday", on: true, blocks: [{ from: "10:00", to: "09:00" }] },
        ...validPayload.days.slice(1),
      ],
    });
    expect(result.success).toBe(false);
  });

  test("rejects a malformed time string", () => {
    const result = availabilitySaveSchema.safeParse({
      ...validPayload,
      days: [
        { name: "Monday", on: true, blocks: [{ from: "25:00", to: "26:00" }] },
        ...validPayload.days.slice(1),
      ],
    });
    expect(result.success).toBe(false);
  });

  test("rejects a rule value outside its allowed options", () => {
    const result = availabilitySaveSchema.safeParse({
      ...validPayload,
      rules: validPayload.rules.map((rule) =>
        rule.label === "Minimum notice" ? { ...rule, value: "99 hours" } : rule,
      ),
    });
    expect(result.success).toBe(false);
  });

  test("rejects a time-off entry with an empty date range", () => {
    const result = availabilitySaveSchema.safeParse({
      ...validPayload,
      timeOff: [{ dates: "", reason: "Holiday" }],
    });
    expect(result.success).toBe(false);
  });

  test("allows a day that is off to keep its stored blocks", () => {
    const result = availabilitySaveSchema.safeParse({
      ...validPayload,
      days: validPayload.days.map((day) =>
        day.name === "Sunday" ? { ...day, on: false } : day,
      ),
    });
    expect(result.success).toBe(true);
  });
});

describe("parseMinimumNoticeHours", () => {
  test("reads the hours integer from the Minimum notice rule", () => {
    expect(parseMinimumNoticeHours(seedAvailability.rules)).toBe(12);
  });

  test("follows the rule when the coach changes it", () => {
    const rules = seedAvailability.rules.map((rule) =>
      rule.label === "Minimum notice" ? { ...rule, value: "24 hours" } : rule,
    );
    expect(parseMinimumNoticeHours(rules)).toBe(24);
  });
});

describe("toAvailabilityWrite", () => {
  test("preserves the slot engine inputs and derives min-notice from rules", () => {
    const changed = {
      ...validPayload,
      rules: validPayload.rules.map((rule) =>
        rule.label === "Minimum notice" ? { ...rule, value: "24 hours" } : rule,
      ),
    };
    const write = toAvailabilityWrite(changed);

    expect(write.availability.days).toEqual(changed.days);
    expect(write.availability.rules).toEqual(changed.rules);
    // Driving the slot cutoff: the integer tracks the rule the coach picked.
    expect(write.availability.minimumNoticeHours).toBe(24);
  });

  test("maps time off to stable, ordered rows", () => {
    const write = toAvailabilityWrite(validPayload);
    expect(write.timeOff).toEqual(
      validPayload.timeOff.map((entry, index) => ({
        dates: entry.dates,
        reason: entry.reason,
        sort: index,
      })),
    );
  });
});
