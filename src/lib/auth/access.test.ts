import { describe, expect, test } from "vitest";
import { decideAccess, isOwnerEmail } from "./access";

// Pure authorization logic — no Supabase, no DB, no cookies. These prove the
// portal-vs-admin decisions that proxy.ts and the layouts/actions all re-use.
// See 05-auth.md (route protection) and 06-testing-strategy.md (auth helpers).

describe("isOwnerEmail", () => {
  test("matches the configured owner email", () => {
    expect(isOwnerEmail("owner@example.com", "owner@example.com")).toBe(true);
  });

  test("is case-insensitive and trims surrounding whitespace", () => {
    expect(isOwnerEmail("  Owner@Example.COM  ", "owner@example.com")).toBe(
      true,
    );
  });

  test("rejects a different email", () => {
    expect(isOwnerEmail("client@example.com", "owner@example.com")).toBe(false);
  });

  test("rejects when either side is missing", () => {
    expect(isOwnerEmail(undefined, "owner@example.com")).toBe(false);
    expect(isOwnerEmail("owner@example.com", undefined)).toBe(false);
    expect(isOwnerEmail(null, null)).toBe(false);
  });
});

describe("decideAccess", () => {
  const owner = "owner@example.com";

  test("unauthenticated portal visitor is redirected to login", () => {
    expect(
      decideAccess({ path: "/portal", email: null, ownerEmail: owner }),
    ).toEqual({ allow: false, redirectTo: "/login" });
  });

  test("authenticated client may enter the portal", () => {
    expect(
      decideAccess({
        path: "/portal",
        email: "client@example.com",
        ownerEmail: owner,
      }),
    ).toEqual({ allow: true });
  });

  test("the owner has no portal and is sent to the admin area", () => {
    for (const path of ["/portal", "/portal/book"]) {
      expect(decideAccess({ path, email: owner, ownerEmail: owner })).toEqual({
        allow: false,
        redirectTo: "/admin",
      });
    }
  });

  test("unauthenticated admin visitor is redirected to login", () => {
    expect(
      decideAccess({ path: "/admin", email: null, ownerEmail: owner }),
    ).toEqual({ allow: false, redirectTo: "/login" });
  });

  test("a non-owner authenticated user is denied the admin area", () => {
    expect(
      decideAccess({
        path: "/admin/bookings",
        email: "client@example.com",
        ownerEmail: owner,
      }),
    ).toEqual({ allow: false, redirectTo: "/portal" });
  });

  test("the owner may enter any admin route", () => {
    expect(
      decideAccess({
        path: "/admin/bookings",
        email: owner,
        ownerEmail: owner,
      }),
    ).toEqual({ allow: true });
  });

  test("non-protected paths are always allowed", () => {
    expect(
      decideAccess({ path: "/", email: null, ownerEmail: owner }),
    ).toEqual({ allow: true });
    expect(
      decideAccess({ path: "/book", email: null, ownerEmail: owner }),
    ).toEqual({ allow: true });
  });
});
