import { describe, expect, test } from "vitest";
import { cancelOutcome, isLateCancel } from "./cancel-window";

const HOUR = 60 * 60 * 1000;
const startsAt = new Date("2027-01-12T15:00:00Z");
const hoursBefore = (hours: number) =>
  new Date(startsAt.getTime() - hours * HOUR);

describe("the late-cancel window", () => {
  test("exactly the window before the start is still free", () => {
    expect(isLateCancel(startsAt, hoursBefore(24), 24)).toBe(false);
  });

  test("a millisecond later is inside the window", () => {
    expect(
      isLateCancel(startsAt, new Date(hoursBefore(24).getTime() + 1), 24),
    ).toBe(true);
  });

  test("well before the window is free", () => {
    expect(isLateCancel(startsAt, hoursBefore(72), 24)).toBe(false);
  });

  test("follows the window the coach saved", () => {
    expect(isLateCancel(startsAt, hoursBefore(30), 48)).toBe(true);
    expect(isLateCancel(startsAt, hoursBefore(12), 12)).toBe(false);
  });

  test("a window of none is never late", () => {
    expect(isLateCancel(startsAt, hoursBefore(0.01), 0)).toBe(false);
  });
});

describe("what a client's cancellation does", () => {
  test("before the window, a paid session comes back", () => {
    expect(cancelOutcome({ startsAt, paid: true }, hoursBefore(24), 24)).toBe(
      "credit-back",
    );
  });

  test("inside the window, a paid session is used", () => {
    expect(cancelOutcome({ startsAt, paid: true }, hoursBefore(23), 24)).toBe(
      "credit-used",
    );
  });

  test("a call with no credit only frees the time, at any point", () => {
    expect(cancelOutcome({ startsAt, paid: false }, hoursBefore(48), 24)).toBe(
      "slot-only",
    );
    expect(cancelOutcome({ startsAt, paid: false }, hoursBefore(1), 24)).toBe(
      "slot-only",
    );
  });
});
