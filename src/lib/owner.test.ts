import { describe, expect, test } from "vitest";
import { isOwnerEmail } from "./owner";

describe("isOwnerEmail", () => {
  const owner = "coach@example.com";

  test("accepts the configured owner email", () => {
    expect(isOwnerEmail("coach@example.com", owner)).toBe(true);
  });

  test("is case- and whitespace-insensitive", () => {
    expect(isOwnerEmail("  Coach@Example.COM ", owner)).toBe(true);
  });

  test("rejects any other email", () => {
    expect(isOwnerEmail("someone@example.com", owner)).toBe(false);
  });

  test("rejects a null/empty candidate", () => {
    expect(isOwnerEmail(null, owner)).toBe(false);
    expect(isOwnerEmail("", owner)).toBe(false);
  });

  test("rejects everyone when no owner is configured", () => {
    expect(isOwnerEmail("coach@example.com", undefined)).toBe(false);
    expect(isOwnerEmail("coach@example.com", "")).toBe(false);
  });
});
