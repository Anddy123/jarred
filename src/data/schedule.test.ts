import { describe, expect, test } from "vitest";
import {
  buildBookingDays,
  isSlotOpen,
  nextWeekday,
  parseScheduleRules,
  type CalendarInput,
} from "./schedule";
import { availability } from "./seed";

// 2026-12-17 05:30 UTC is still Wednesday Dec 16, 10:30 PM in Phoenix.
const lateWednesday = new Date("2026-12-17T05:30:00Z");

function week(blocks: { from: string; to: string }[]) {
  return availability.days.map((day) => ({ ...day, on: true, blocks }));
}

const base: CalendarInput = {
  now: lateWednesday,
  minutes: 60,
  days: week([{ from: "09:00", to: "12:00" }]),
  rules: {
    minimumNoticeHours: 2,
    horizonDays: 14,
    bufferMinutes: 0,
    maxPerDay: 8,
    lateCancelHours: 24,
  },
  timeOff: [],
  busy: [],
};

// 10:00 AM – 11:00 AM on Thursday Dec 17, Phoenix.
const thursdayAtTen = {
  startsAt: new Date("2026-12-17T17:00:00Z"),
  endsAt: new Date("2026-12-17T18:00:00Z"),
};

function thursday(input: Partial<CalendarInput> = {}) {
  return buildBookingDays({ ...base, ...input })[1];
}

const open = (day: ReturnType<typeof thursday>) =>
  day.slots.filter((slot) => !slot.taken).map((slot) => slot.label);
const labels = (day: ReturnType<typeof thursday>) =>
  day.slots.map((slot) => slot.label);

describe("weekly hours", () => {
  test("days start from today in Phoenix and slots are stored in UTC", () => {
    const days = buildBookingDays(base);
    expect(days[0].label).toBe("Wed, Dec 16");
    expect(days[1].slots[0]).toEqual({
      label: "9:00 AM",
      startsAt: "2026-12-17T16:00:00.000Z",
      taken: false,
    });
  });

  test("starts are every 30 minutes and the session must fit the block", () => {
    expect(labels(thursday())).toEqual([
      "9:00 AM",
      "9:30 AM",
      "10:00 AM",
      "10:30 AM",
      "11:00 AM",
    ]);
    expect(labels(thursday({ minutes: 30 })).at(-1)).toBe("11:30 AM");
    expect(labels(thursday({ minutes: 240 }))).toEqual([]);
  });

  test("overlapping blocks don't repeat a start", () => {
    const days = week([
      { from: "10:00", to: "12:00" },
      { from: "09:00", to: "11:00" },
    ]);
    expect(labels(thursday({ days, minutes: 60 }))).toEqual([
      "9:00 AM",
      "9:30 AM",
      "10:00 AM",
      "10:30 AM",
      "11:00 AM",
    ]);
  });

  test("a day that is off has no slots, even with stored blocks", () => {
    const days = base.days.map((day) =>
      day.name === "Thursday" ? { ...day, on: false } : day,
    );
    expect(thursday({ days }).slots).toEqual([]);
  });
});

describe("booking rules", () => {
  test("slots inside the minimum notice are taken", () => {
    const rules = { ...base.rules, minimumNoticeHours: 12 };
    // 12 hours from 10:30 PM is 10:30 AM.
    expect(open(thursday({ rules }))).toEqual(["10:30 AM", "11:00 AM"]);
  });

  test("the horizon limits how many days are offered", () => {
    expect(buildBookingDays(base)).toHaveLength(14);
    expect(buildBookingDays(base).at(-1)?.label).toBe("Tue, Dec 29");
  });

  test("a booking takes every start that would overlap it", () => {
    expect(open(thursday({ busy: [thursdayAtTen] }))).toEqual([
      "9:00 AM",
      "11:00 AM",
    ]);
  });

  test("the buffer applies on both sides of a booking", () => {
    const rules = { ...base.rules, bufferMinutes: 15 };
    expect(open(thursday({ rules, busy: [thursdayAtTen] }))).toEqual([]);
  });

  test("a full day closes, and only that day", () => {
    const rules = { ...base.rules, maxPerDay: 1 };
    const days = buildBookingDays({ ...base, rules, busy: [thursdayAtTen] });
    expect(open(days[1])).toEqual([]);
    expect(open(days[2])).not.toEqual([]);
  });

  test("time off blocks its first through last day", () => {
    const days = buildBookingDays({
      ...base,
      timeOff: [{ startsOn: "2026-12-17", endsOn: "2026-12-18" }],
    });
    expect(days[1].slots).toEqual([]);
    expect(days[2].slots).toEqual([]);
    expect(days[3].slots).not.toEqual([]);
  });
});

test("isSlotOpen agrees with what was offered", () => {
  const at = (iso: string) => isSlotOpen(base, new Date(iso));
  expect(at("2026-12-17T16:00:00Z")).toBe(true);
  expect(at("2026-12-17T16:15:00Z")).toBe(false); // off the half-hour grid
  expect(at("2026-12-17T23:00:00Z")).toBe(false); // outside hours
  expect(at("2026-12-31T16:00:00Z")).toBe(false); // past the horizon
  expect(
    isSlotOpen({ ...base, busy: [thursdayAtTen] }, thursdayAtTen.startsAt),
  ).toBe(false);
});

test("the admin's rule labels become engine numbers", () => {
  expect(parseScheduleRules(availability.rules)).toEqual({
    minimumNoticeHours: 12,
    horizonDays: 28,
    bufferMinutes: 15,
    maxPerDay: 8,
    lateCancelHours: 24,
  });
  const noBuffer = availability.rules.map((rule) =>
    rule.label === "Buffer between sessions"
      ? { ...rule, value: "None" }
      : rule,
  );
  expect(parseScheduleRules(noBuffer).bufferMinutes).toBe(0);
  expect(() => parseScheduleRules([])).toThrow(/Minimum notice/);
});

test("nextWeekday skips today", () => {
  expect(nextWeekday(lateWednesday, 4)).toBe("Thu, Dec 17");
  expect(nextWeekday(lateWednesday, 3)).toBe("Wed, Dec 23");
});
