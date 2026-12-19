import { describe, expect, test } from "vitest";
import { hasProgrammingAccess, paidThroughOf } from "./subscription-access";

const now = new Date("2026-12-16T12:00:00Z");
const later = new Date("2026-12-16T12:00:01Z");
const earlier = new Date("2026-12-16T11:59:59Z");

const access = (
  status: string,
  paidThrough: Date | null,
  cancelAtPeriodEnd = false,
) => hasProgrammingAccess({ status, paidThrough, cancelAtPeriodEnd }, now);

test("active and trialing subscribers have access", () => {
  expect(access("active", later)).toBe(true);
  expect(access("trialing", later)).toBe(true);
});

test("a renewal Stripe hasn't reported yet doesn't lock anyone out", () => {
  expect(access("active", earlier)).toBe(true);
  expect(access("active", null)).toBe(true);
});

test("cancelling at period end keeps access until exactly then", () => {
  expect(access("active", later, true)).toBe(true);
  expect(access("active", now, true)).toBe(false);
  expect(access("active", earlier, true)).toBe(false);
  expect(access("trialing", earlier, true)).toBe(false);
});

test("a failed payment keeps access only for time already paid for", () => {
  expect(access("past_due", later)).toBe(true);
  expect(access("past_due", now)).toBe(false);
  expect(access("past_due", null)).toBe(false);
});

test("cancelled at once, access lasts to the end of the time already paid for", () => {
  expect(access("canceled", later)).toBe(true);
  expect(access("canceled", now)).toBe(false);
  expect(access("canceled", earlier)).toBe(false);
  expect(access("canceled", null)).toBe(false);
});

test.each([
  "unpaid",
  "incomplete",
  "incomplete_expired",
  "paused",
  "some_future_status",
])("%s has no access, even inside the period", (status) => {
  expect(access(status, later)).toBe(false);
});

test("no subscription, no access", () => {
  expect(hasProgrammingAccess(null, now)).toBe(false);
});

describe("paidThroughOf", () => {
  const start = new Date("2026-12-01T00:00:00Z");
  const end = new Date("2027-01-01T00:00:00Z");
  const paid = (status: string, cancellationReason: string | null = null) =>
    paidThroughOf({ status, start, end, cancellationReason });

  test("a paid period is paid for to its end", () => {
    expect(paid("active")).toEqual(end);
    expect(paid("trialing")).toEqual(end);
  });

  test("a period whose payment failed is paid for only up to its start", () => {
    expect(paid("past_due")).toEqual(start);
  });

  test("cancelled on request, the period already paid for still counts", () => {
    expect(paid("canceled", "cancellation_requested")).toEqual(end);
    expect(paid("canceled")).toEqual(end);
  });

  test("cancelled because payment failed or was disputed, the period doesn't", () => {
    expect(paid("canceled", "payment_failed")).toEqual(start);
    expect(paid("canceled", "payment_disputed")).toEqual(start);
  });
});
