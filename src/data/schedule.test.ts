import { expect, test } from "vitest";
import { buildBookingDays, nextWeekday } from "./schedule";

// 2026-12-17 05:30 UTC is still Wednesday Dec 16, 10:30 PM in Phoenix.
const lateWednesday = new Date("2026-12-17T05:30:00Z");

test("days start from today in Phoenix and slots are stored in UTC", () => {
  const days = buildBookingDays(lateWednesday);
  expect(days).toHaveLength(7);
  expect(days[0].label).toBe("Wed, Dec 16");
  expect(days[1].slots[0]).toMatchObject({
    label: "5:00 AM",
    startsAt: "2026-12-17T12:00:00.000Z",
  });
});

test("slots inside the 12-hour notice window or already booked are taken", () => {
  const [wednesday, thursday] = buildBookingDays(lateWednesday);
  expect(wednesday.slots.every((slot) => slot.taken)).toBe(true);
  const open = thursday.slots.filter((slot) => !slot.taken);
  expect(open.map((slot) => slot.label)).toEqual([
    "12:00 PM",
    "4:30 PM",
    "5:30 PM",
  ]);
});

test("nextWeekday skips today", () => {
  expect(nextWeekday(lateWednesday, 4)).toBe("Thu, Dec 17");
  expect(nextWeekday(lateWednesday, 3)).toBe("Wed, Dec 23");
});
