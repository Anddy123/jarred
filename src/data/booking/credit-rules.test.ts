import { describe, expect, test } from "vitest";
import type { BookingDay } from "../types";
import type { PurchaseBalance } from "./balance-rules";
import { beforeExpiry, creditDays, whyNoCredit } from "./credit-rules";

const at = (iso: string) => new Date(iso);
const now = at("2027-01-10T12:00:00Z");

function purchase(patch: Partial<PurchaseBalance> = {}): PurchaseBalance {
  return {
    purchaseId: "pack",
    clientId: "client",
    serviceId: "pack-8",
    serviceName: "8-session pack",
    minutes: 60,
    status: "active",
    sessions: 8,
    used: 5,
    remaining: 3,
    expiresAt: null,
    createdAt: at("2027-01-01T00:00:00Z"),
    ...patch,
  };
}

const day = (...slots: [startsAt: string, taken?: boolean][]): BookingDay => ({
  id: "2027-01-20",
  weekday: "Wed",
  day: 20,
  label: "Wed, Jan 20",
  month: "January 2027",
  slots: slots.map(([startsAt, taken = false]) => ({
    label: startsAt,
    startsAt,
    taken,
  })),
});

describe("why a client has nothing to spend", () => {
  const usedUp = purchase({ used: 8, remaining: 0 });
  const expired = purchase({ remaining: 0, expiresAt: now });

  test.each([
    ["nothing is wrong while a session is left", [expired, purchase()], null],
    ["nothing was ever bought", [], "no-sessions"],
    ["everything is used", [usedUp], "no-sessions"],
    ["sessions were left when the pack expired", [usedUp, expired], "expired"],
    [
      "a pack used up before it expired wasn't lost to the date",
      [{ ...usedUp, expiresAt: now }],
      "no-sessions",
    ],
    [
      "a refunded pack isn't an expired one",
      [{ ...expired, status: "refunded" as const }],
      "no-sessions",
    ],
  ])("%s", (_, purchases, reason) => {
    expect(whyNoCredit(purchases, now)).toBe(reason);
  });
});

describe("the times a client's sessions can be booked at", () => {
  const nine = "2027-01-20T16:00:00.000Z";
  const halfPast = "2027-01-20T16:30:00.000Z";
  const ten = "2027-01-20T17:00:00.000Z";
  const open = (days: BookingDay[]) =>
    days.flatMap((d) => d.slots.filter((s) => !s.taken).map((s) => s.startsAt));

  test("taken times stay taken, and open ones say what they spend", () => {
    const result = creditDays([purchase()], { 60: [day([nine], [ten, true])] });
    expect(open(result.days)).toEqual([nine]);
    expect(result.days[0].slots[0].spends).toBe("8-session pack · 60 min");
    expect(result.lastStart).toBeNull();
  });

  test("a time past the last expiry can't be picked", () => {
    const expiresAt = at(ten);
    const result = creditDays([purchase({ expiresAt })], {
      60: [day([nine], [ten])],
    });
    expect(open(result.days)).toEqual([nine]);
    expect(result.days[0].slots).toHaveLength(2);
    expect(result.lastStart).toEqual(expiresAt);
  });

  test("an expiry that rules nothing out isn't mentioned", () => {
    const result = creditDays([purchase({ expiresAt: at(ten) })], {
      60: [day([nine], [ten, true])],
    });
    expect(result.lastStart).toBeNull();
  });

  test("each time is as long as the session it would come out of", () => {
    const short = purchase({
      serviceName: "Check-in",
      minutes: 30,
      expiresAt: at(halfPast),
    });
    const result = creditDays([short, purchase()], {
      30: [day([nine], [halfPast], [ten])],
      60: [day([nine, true], [ten])],
    });
    expect(
      result.days[0].slots.map(({ startsAt, spends }) => [startsAt, spends]),
    ).toEqual([
      [nine, "Check-in · 30 min"],
      [ten, "8-session pack · 60 min"],
    ]);
  });
});

describe("times a booked session can move to", () => {
  const nine = "2027-01-20T16:00:00.000Z";
  const ten = "2027-01-20T17:00:00.000Z";
  const taken = (days: BookingDay[]) => days[0].slots.map((slot) => slot.taken);

  test("a time at the pack's expiry or later is taken", () => {
    expect(taken(beforeExpiry([day([nine], [ten])], at(ten)))).toEqual([
      false,
      true,
    ]);
  });

  test("a pack that never expires leaves every time as it was", () => {
    expect(taken(beforeExpiry([day([nine], [ten, true])], null))).toEqual([
      false,
      true,
    ]);
  });
});
