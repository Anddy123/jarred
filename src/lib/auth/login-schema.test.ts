import { describe, expect, test } from "vitest";
import { confirmRedirectTarget, emailSchema } from "./login-schema";

// Pure boundary validation + post-confirm routing. The server action and the
// /auth/confirm route handler both reuse these so the rules are tested once,
// DB- and network-free. See 05-auth.md and the "validate input with Zod" rule.

describe("emailSchema", () => {
  test("accepts and normalizes a valid email", () => {
    const parsed = emailSchema.parse({ email: "  Person@Example.COM " });
    expect(parsed.email).toBe("person@example.com");
  });

  test("rejects a missing or malformed email", () => {
    expect(emailSchema.safeParse({ email: "" }).success).toBe(false);
    expect(emailSchema.safeParse({ email: "nope" }).success).toBe(false);
    expect(emailSchema.safeParse({}).success).toBe(false);
  });

  test("rejects an overlong email and unknown keys", () => {
    const long = `${"a".repeat(250)}@example.com`;
    expect(emailSchema.safeParse({ email: long }).success).toBe(false);
    expect(
      emailSchema.safeParse({ email: "a@example.com", next: "/admin" }).success,
    ).toBe(false);
  });
});

describe("confirmRedirectTarget", () => {
  const owner = "owner@example.com";

  test("sends the owner to the admin area", () => {
    expect(confirmRedirectTarget(owner, owner)).toBe("/admin");
  });

  test("sends a client to the portal", () => {
    expect(confirmRedirectTarget("client@example.com", owner)).toBe("/portal");
  });

  test("defaults to the portal when the email is unknown", () => {
    expect(confirmRedirectTarget(null, owner)).toBe("/portal");
  });
});
