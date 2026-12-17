import { describe, expect, test } from "vitest";
import {
  choosePurchase,
  remainingSessions,
  sumBalances,
  type PurchaseBalance,
} from "./balance-rules";

const at = (iso: string) => new Date(iso);
const now = at("2027-01-10T12:00:00Z");

function purchase(
  purchaseId: string,
  patch: Partial<PurchaseBalance> = {},
): PurchaseBalance {
  return {
    purchaseId,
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

describe("remainingSessions", () => {
  const pack = { status: "active", sessions: 8, expiresAt: null } as const;

  test.each([
    ["what hasn't been used", pack, 3, 5],
    ["never less than nothing", pack, 9, 0],
    ["nothing once refunded", { ...pack, status: "refunded" as const }, 3, 0],
    ["nothing from the moment it expires", { ...pack, expiresAt: now }, 3, 0],
    [
      "everything until that moment",
      { ...pack, expiresAt: at("2027-01-10T12:00:00.001Z") },
      3,
      5,
    ],
  ])("%s", (_, bought, used, left) => {
    expect(remainingSessions(bought, used, now)).toBe(left);
  });
});

describe("choosePurchase", () => {
  const startsAt = at("2027-01-20T16:00:00Z");
  const pick = (...purchases: PurchaseBalance[]) =>
    choosePurchase(purchases, startsAt)?.purchaseId ?? null;

  test("spends the one expiring soonest, never-expiring last", () => {
    expect(
      pick(
        purchase("never"),
        purchase("march", { expiresAt: at("2027-03-01T00:00:00Z") }),
        purchase("february", { expiresAt: at("2027-02-01T00:00:00Z") }),
      ),
    ).toBe("february");
  });

  test("spends the older of two that never expire", () => {
    expect(
      pick(
        purchase("new", { createdAt: at("2027-01-05T00:00:00Z") }),
        purchase("old"),
      ),
    ).toBe("old");
  });

  test("passes over one with nothing left", () => {
    expect(
      pick(
        purchase("empty", {
          remaining: 0,
          expiresAt: at("2027-02-01T00:00:00Z"),
        }),
        purchase("never"),
      ),
    ).toBe("never");
  });

  test("the session must start before the pack expires", () => {
    expect(pick(purchase("same moment", { expiresAt: startsAt }))).toBeNull();
    expect(
      pick(purchase("just after", { expiresAt: at("2027-01-20T16:00:01Z") })),
    ).toBe("just after");
  });
});

test("sumBalances leaves used-up purchases out of both numbers", () => {
  expect(
    sumBalances([
      purchase("used up", { remaining: 0 }),
      purchase("pack", { remaining: 5 }),
      purchase("single", { sessions: 1, remaining: 1 }),
    ]),
  ).toEqual({ remaining: 6, sessions: 9 });
  expect(sumBalances([])).toEqual({ remaining: 0, sessions: 0 });
});
