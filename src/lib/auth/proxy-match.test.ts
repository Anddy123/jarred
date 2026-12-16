import { describe, expect, test } from "vitest";
import { shouldProcessPath } from "./proxy-match";

// The proxy matcher excludes static assets and the Stripe webhook (which must
// never be gated or have its cookies touched). This pure predicate mirrors the
// `config.matcher` so it can be unit-tested without booting Next. See 05-auth.md.

describe("shouldProcessPath", () => {
  test("processes app routes", () => {
    expect(shouldProcessPath("/")).toBe(true);
    expect(shouldProcessPath("/portal")).toBe(true);
    expect(shouldProcessPath("/admin/bookings")).toBe(true);
    expect(shouldProcessPath("/login")).toBe(true);
  });

  test("skips Next internal + image optimizer assets", () => {
    expect(shouldProcessPath("/_next/static/chunk.js")).toBe(false);
    expect(shouldProcessPath("/_next/image")).toBe(false);
  });

  test("skips the favicon and common static files", () => {
    expect(shouldProcessPath("/favicon.ico")).toBe(false);
  });

  test("skips the Stripe webhook so its cookies are never touched", () => {
    expect(shouldProcessPath("/api/stripe/webhook")).toBe(false);
  });

  test("still processes other api routes", () => {
    expect(shouldProcessPath("/auth/confirm")).toBe(true);
  });
});
