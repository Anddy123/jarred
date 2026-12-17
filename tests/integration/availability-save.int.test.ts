import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { availability as seedAvailability } from "@/data/seed";
import { getAvailability, getBookingDays } from "@/data/queries";
import { persistAvailability } from "@/data/availability-write-db";
import { saveAvailability } from "@/app/admin/availability/actions";
import * as owner from "@/lib/auth/owner";

// Integration coverage for the write path against the ephemeral test DB: the
// coach's save persists to availability + time_off and the read seam
// (getAvailability / getBookingDays) reflects it immediately — the end-to-end
// "saved availability drives the slots offered" criterion.

afterEach(() => {
  vi.restoreAllMocks();
});

// The integration run shares one ephemeral DB across files (global-setup,
// fileParallelism: false). This file mutates the editable availability columns
// (days/rules/min-notice) and time_off, so restore the seed values afterwards
// to keep other files isolated. persistAvailability resets exactly those
// columns.
afterAll(async () => {
  await persistAvailability({
    days: seedAvailability.days,
    rules: seedAvailability.rules,
    timeOff: seedAvailability.timeOff,
  });
});

describe("persistAvailability + read round-trip", () => {
  beforeAll(() => {
    expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  });

  test("getAvailability reflects edited days, rules and time off", async () => {
    const edited = {
      days: seedAvailability.days.map((day) =>
        day.name === "Sunday" ? { ...day, on: true } : day,
      ),
      rules: seedAvailability.rules.map((rule) =>
        rule.label === "Minimum notice" ? { ...rule, value: "24 hours" } : rule,
      ),
      timeOff: [{ dates: "Feb 14", reason: "Closed" }],
    };

    await persistAvailability(edited);
    const result = await getAvailability();

    expect(result.days.find((d) => d.name === "Sunday")?.on).toBe(true);
    expect(result.rules.find((r) => r.label === "Minimum notice")?.value).toBe(
      "24 hours",
    );
    expect(result.timeOff).toEqual([{ dates: "Feb 14", reason: "Closed" }]);
  });

  test("a bigger minimum-notice rule takes more near-term slots in getBookingDays", async () => {
    const base = {
      days: seedAvailability.days,
      rules: seedAvailability.rules,
      timeOff: seedAvailability.timeOff,
    };

    await persistAvailability({
      ...base,
      rules: base.rules.map((rule) =>
        rule.label === "Minimum notice" ? { ...rule, value: "2 hours" } : rule,
      ),
    });
    const lenient = (await getBookingDays([60]))[60];

    await persistAvailability({
      ...base,
      rules: base.rules.map((rule) =>
        rule.label === "Minimum notice" ? { ...rule, value: "24 hours" } : rule,
      ),
    });
    const strict = (await getBookingDays([60]))[60];

    const openCount = (days: typeof lenient) =>
      days.reduce(
        (total, day) => total + day.slots.filter((s) => !s.taken).length,
        0,
      );

    // A longer notice window can only remove near-term slots, never add them.
    expect(openCount(strict)).toBeLessThan(openCount(lenient));
  });
});

describe("saveAvailability server action owner gate", () => {
  const payload = {
    days: seedAvailability.days,
    rules: seedAvailability.rules,
    timeOff: seedAvailability.timeOff,
  };

  test("rejects a non-owner without writing", async () => {
    vi.spyOn(owner, "requireOwner").mockRejectedValue(
      new Error("Not authorized"),
    );
    const result = await saveAvailability(payload);
    expect(result.ok).toBe(false);
  });

  test("rejects an invalid payload with a validation error", async () => {
    vi.spyOn(owner, "requireOwner").mockResolvedValue(undefined);
    const result = await saveAvailability({
      ...payload,
      rules: payload.rules.map((rule) =>
        rule.label === "Minimum notice" ? { ...rule, value: "99 hours" } : rule,
      ),
    });
    expect(result.ok).toBe(false);
  });

  test("says which time off it can't read", async () => {
    vi.spyOn(owner, "requireOwner").mockResolvedValue(undefined);
    const result = await saveAvailability({
      ...payload,
      timeOff: [{ dates: "sometime soon", reason: "Travel" }],
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('"sometime soon"');
  });

  test("persists when the caller is the owner", async () => {
    vi.spyOn(owner, "requireOwner").mockResolvedValue(undefined);
    const result = await saveAvailability({
      ...payload,
      timeOff: [{ dates: "Mar 1", reason: "Travel" }],
    });
    expect(result.ok).toBe(true);
    expect((await getAvailability()).timeOff).toEqual([
      { dates: "Mar 1", reason: "Travel" },
    ]);
  });
});
