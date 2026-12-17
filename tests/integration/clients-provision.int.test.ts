import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import {
  clientForSessionUser,
  ensureClientForUser,
  getClientByUserId,
  upsertClientForContact,
} from "@/data/clients";
import { getDb } from "@/db";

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

  test("a guest who already paid is matched by email on first sign-in", async () => {
    const guest = await upsertClientForContact(getDb(), {
      email: "Guest@Example.com",
      name: "Guest",
      phone: "6025550100",
    });
    expect(guest.userId).toBeNull();

    const userId = randomUUID();
    const client = await ensureClientForUser({
      id: userId,
      email: "guest@example.com",
    });
    expect(client).toMatchObject({ id: guest.id, userId, name: "Guest" });
  });

  test("paying again keeps the details already on file", async () => {
    const contact = { email: "kept@example.com", phone: "1234567" };
    const first = await upsertClientForContact(getDb(), {
      ...contact,
      name: "Real Name",
    });
    const second = await upsertClientForContact(getDb(), {
      ...contact,
      name: "Somebody Else",
    });
    expect(second).toEqual(first);
  });

  test("returns null for an auth user with no client row", async () => {
    expect(await getClientByUserId(randomUUID())).toBeNull();
  });
});

describe("clientForSessionUser", () => {
  test("a signed-in user without a client row gets one, linked to them", async () => {
    const userId = randomUUID();
    expect(await getClientByUserId(userId)).toBeNull();

    const client = await clientForSessionUser({
      id: userId,
      email: "No-Row@Example.com",
    });
    expect(client).toMatchObject({ userId, email: "no-row@example.com" });
    expect((await getClientByUserId(userId))?.id).toBe(client?.id);
  });

  test("an existing row is returned as it is", async () => {
    const userId = randomUUID();
    const first = await ensureClientForUser({
      id: userId,
      email: "has-row@example.com",
      name: "Has Row",
    });
    const again = await clientForSessionUser({
      id: userId,
      email: "has-row@example.com",
    });
    expect(again).toEqual(first);
  });

  test("without an email there is nothing to match, so no row", async () => {
    expect(await clientForSessionUser({ id: randomUUID(), email: null })).toBeNull();
  });
});
