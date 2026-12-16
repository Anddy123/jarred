import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import { ensureClientForUser, getClientByUserId } from "@/data/clients";

// Provisioning the clients↔auth-user link (#2), observed through the data-layer
// seam against the ephemeral DB set up by global-setup (DATABASE_URL already
// points at it). Uses the service-role connection, so it writes regardless of
// RLS — the path the confirm route / webhook take.

describe("ensureClientForUser", () => {
  beforeAll(() => {
    expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  });

  test("creates a client row linked to the auth user on first sign-in", async () => {
    const userId = randomUUID();
    const created = await ensureClientForUser({
      id: userId,
      email: "new@example.com",
      name: "New Client",
    });

    expect(created.userId).toBe(userId);
    expect(created.email).toBe("new@example.com");

    const found = await getClientByUserId(userId);
    expect(found?.id).toBe(created.id);
    expect(found?.email).toBe("new@example.com");
  });

  test("is idempotent: a second sign-in matches the same row", async () => {
    const userId = randomUUID();
    const first = await ensureClientForUser({
      id: userId,
      email: "repeat@example.com",
    });
    const second = await ensureClientForUser({
      id: userId,
      email: "repeat@example.com",
    });

    expect(second.id).toBe(first.id);
  });

  test("returns null for an auth user with no client row", async () => {
    expect(await getClientByUserId(randomUUID())).toBeNull();
  });
});
