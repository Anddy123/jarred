import { describe, expect, test } from "vitest";
import { dollarsToCents } from "./format";

// Prices are typed in dollars and stored in cents. Floating point makes
// 19.99 * 100 = 1998.9999999999998, so the conversion must not multiply.

describe("dollarsToCents", () => {
  test("converts dollars and cents exactly", () => {
    expect(dollarsToCents("19.99")).toBe(1999);
    expect(dollarsToCents("0.29")).toBe(29);
    expect(dollarsToCents("1.10")).toBe(110);
    expect(dollarsToCents("79.5")).toBe(7950);
    expect(dollarsToCents("95")).toBe(9500);
    expect(dollarsToCents(" 680 ")).toBe(68000);
    expect(dollarsToCents("4.35")).toBe(435);
  });

  test("returns NaN for anything that isn't a dollar amount", () => {
    for (const text of ["", "abc", "1.999", "-5", "1e3", ".5.5"]) {
      expect(dollarsToCents(text)).toBeNaN();
    }
  });
});
