import { describe, expect, test } from "vitest";
import { promoInputSchema } from "./input";

const now = new Date("2026-12-16T18:00:00Z");
const schema = promoInputSchema(now);
const base = {
  code: "SPRING-20",
  percentOff: 20,
  amountOffCents: null,
  maxRedemptions: null,
  expiresOn: null,
};
const accepts = (patch: object) =>
  schema.safeParse({ ...base, ...patch }).success;

describe("a new promo code", () => {
  test("is stored in capitals and limited to what Stripe allows", () => {
    expect(schema.parse({ ...base, code: " spring-20 " }).code).toBe(
      "SPRING-20",
    );
    for (const code of ["", "AB", "TWO WORDS", "50%", "x".repeat(31), "É20"]) {
      expect(accepts({ code })).toBe(false);
    }
  });

  test("takes off either a percentage or an amount", () => {
    expect(accepts({ percentOff: 100 })).toBe(true);
    expect(accepts({ percentOff: 101 })).toBe(false);
    expect(accepts({ percentOff: 0 })).toBe(false);
    expect(accepts({ percentOff: 12.5 })).toBe(false);
    expect(accepts({ percentOff: null, amountOffCents: 1500 })).toBe(true);
    expect(accepts({ percentOff: null, amountOffCents: 0 })).toBe(false);
    expect(accepts({ amountOffCents: 1500 })).toBe(false);
    expect(accepts({ percentOff: null })).toBe(false);
  });

  test("can have a limit on uses", () => {
    expect(accepts({ maxRedemptions: 1 })).toBe(true);
    expect(accepts({ maxRedemptions: 0 })).toBe(false);
    expect(accepts({ maxRedemptions: 1.5 })).toBe(false);
  });

  test("works until the end of its last day in Phoenix", () => {
    expect(
      schema.parse({ ...base, expiresOn: "2027-01-31" }).expiresAt,
    ).toEqual(new Date("2027-02-01T06:59:59Z"));
    expect(schema.parse(base).expiresAt).toBeNull();
    expect(accepts({ expiresOn: "2026-12-16" })).toBe(true);
    expect(accepts({ expiresOn: "2026-12-15" })).toBe(false);
    expect(accepts({ expiresOn: "2027-02-30" })).toBe(false);
    expect(accepts({ expiresOn: "2040-01-01" })).toBe(false);
  });

  test("refuses fields it doesn't know", () => {
    expect(accepts({ active: true })).toBe(false);
  });
});
