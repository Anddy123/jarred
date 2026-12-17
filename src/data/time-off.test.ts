import { expect, test } from "vitest";
import { parseTimeOffDates } from "./time-off";

const december = new Date("2026-12-16T18:00:00Z");

test.each([
  ["Dec 24 – Dec 26", "2026-12-24", "2026-12-26"],
  ["December 24 - 26", "2026-12-24", "2026-12-26"],
  ["dec 24 to dec 26, 2026", "2026-12-24", "2026-12-26"],
  ["Jan 1", "2027-01-01", "2027-01-01"],
  ["Dec 30 — Jan 2", "2026-12-30", "2027-01-02"],
  ["Dec 30 – Jan 2, 2028", "2027-12-30", "2028-01-02"],
  ["Sept. 3, 2027", "2027-09-03", "2027-09-03"],
])("reads %s", (text, startsOn, endsOn) => {
  expect(parseTimeOffDates(text, december)).toEqual({ startsOn, endsOn });
});

test("a range that is under way is this one, not next year's", () => {
  const newYearsDay = new Date("2027-01-01T18:00:00Z");
  expect(parseTimeOffDates("Dec 30 – Jan 2", newYearsDay)).toEqual({
    startsOn: "2026-12-30",
    endsOn: "2027-01-02",
  });
});

test("today is the Phoenix date, not the UTC one", () => {
  // Already Dec 17 in UTC, still Dec 16 in Phoenix.
  const lateEvening = new Date("2026-12-17T05:30:00Z");
  expect(parseTimeOffDates("Dec 16", lateEvening)?.startsOn).toBe("2026-12-16");
});

test.each([
  "next week",
  "Feb 30",
  "Dec 26 – Dec 24",
  "12/24",
  "Foo 12",
  "",
  "Dec",
])("rejects %s", (text) => {
  expect(parseTimeOffDates(text, december)).toBeNull();
});
