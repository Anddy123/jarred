import { describe, expect, test } from "vitest";
import { availability as seedAvailability } from "./seed";
import {
  availabilitySaveSchema,
  toAvailabilityWrite,
} from "./availability-write";

// Pure, DB-free coverage of the availability write path: validation of the
// coach's edits and the transform into the rows queries.ts reads back. The
// behaviour these lock in is "what the coach saves is what clients see".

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

describe("time off and rules the slot engine can't use", () => {
  test("rejects dates it can't read, quoting them", () => {
    const result = availabilitySaveSchema.safeParse({
      ...validPayload,
      timeOff: [{ dates: "next week", reason: "Holiday" }],
    });
    expect(result.error?.issues[0].message).toBe(
      'Can\'t read the time off dates "next week". Write them like Dec 24 – Dec 26.',
    );
  });

  test("rejects a payload with a rule missing", () => {
    const result = availabilitySaveSchema.safeParse({
      ...validPayload,
      rules: validPayload.rules.slice(1),
    });
    expect(result.success).toBe(false);
  });
});

describe("toAvailabilityWrite", () => {
  const now = new Date("2026-12-16T18:00:00Z");

  test("stores the dates time off was read as, in order", () => {
    expect(toAvailabilityWrite(validPayload, now).timeOff).toEqual([
      {
        dates: "Dec 24 – Dec 26",
        reason: "Holiday",
        sort: 0,
        startsOn: "2026-12-24",
        endsOn: "2026-12-26",
      },
      {
        dates: "Jan 1",
        reason: "New Year",
        sort: 1,
        startsOn: "2027-01-01",
        endsOn: "2027-01-01",
      },
    ]);
  });

  test("saving again after time off has passed doesn't move it a year on", () => {
    const stored = new Map([
      ["Dec 24 – Dec 26", { startsOn: "2026-12-24", endsOn: "2026-12-26" }],
    ]);
    const later = new Date("2027-01-10T18:00:00Z");
    expect(
      toAvailabilityWrite(validPayload, later, stored).timeOff[0].startsOn,
    ).toBe("2026-12-24");
  });
});

describe("strict, bounded payload", () => {
  const rejects = (payload: unknown) =>
    expect(availabilitySaveSchema.safeParse(payload).success).toBe(false);

  test("needs exactly the seven weekdays, once each", () => {
    rejects({ ...validPayload, days: validPayload.days.slice(1) });
    rejects({ ...validPayload, days: [...validPayload.days, validPayload.days[0]] });
    rejects({
      ...validPayload,
      days: validPayload.days.map((day) =>
        day.name === "Sunday" ? { ...day, name: "Monday" } : day,
      ),
    });
    rejects({
      ...validPayload,
      days: validPayload.days.map((day) =>
        day.name === "Sunday" ? { ...day, name: "Funday" } : day,
      ),
    });
  });

  test("caps the blocks per day", () => {
    const blocks = Array.from({ length: 13 }, (_, i) => ({
      from: `${String(i + 5).padStart(2, "0")}:00`,
      to: `${String(i + 5).padStart(2, "0")}:30`,
    }));
    rejects({
      ...validPayload,
      days: validPayload.days.map((day) => ({ ...day, blocks })),
    });
  });

  test("caps the rules and the time off entries", () => {
    rejects({
      ...validPayload,
      rules: [...validPayload.rules, ...validPayload.rules, ...validPayload.rules],
    });
    rejects({
      ...validPayload,
      timeOff: Array.from({ length: 101 }, () => ({
        dates: "Jan 1",
        reason: "Holiday",
      })),
    });
  });

  test("caps the time off reason", () => {
    rejects({
      ...validPayload,
      timeOff: [{ dates: "Jan 1", reason: "x".repeat(81) }],
    });
  });

  test("rejects unknown keys at every level", () => {
    rejects({ ...validPayload, extra: true });
    rejects({
      ...validPayload,
      days: validPayload.days.map((day) => ({ ...day, extra: 1 })),
    });
    rejects({
      ...validPayload,
      timeOff: [{ dates: "Jan 1", reason: "Holiday", extra: 1 }],
    });
  });
});
