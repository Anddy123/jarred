import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { cancelSession } from "@/app/admin/bookings/actions";
import { getClientBalance } from "@/data/booking/balance";
import { CACHE_TAGS } from "@/data/cache-tags";
import type { Email } from "@/lib/email";
import { book, buy, clearBookings, newClient } from "./support/rows";

// The coach's cancel button, through the real server action and database. Only
// the session, email delivery and Next's request scope are replaced.

const { session, sent, followUps, tags } = vi.hoisted(() => ({
  session: { email: null as string | null },
  sent: [] as Email[],
  followUps: [] as Promise<void>[],
  tags: [] as string[],
}));
vi.mock("@/lib/auth/session", () => ({
  getSessionUser: async () => session.email && { email: session.email },
}));
vi.mock("@/lib/email", () => ({
  sendEmail: async (email: Email) => void sent.push(email),
}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => void followUps.push(task()),
}));
vi.mock("next/cache", () => ({
  updateTag: (tag: string) => void tags.push(tag),
  revalidatePath: () => {},
}));

const tomorrow = () => new Date(Date.now() + 24 * 60 * 60 * 1000);
let clientId: string;

beforeEach(async () => {
  await clearBookings();
  process.env.OWNER_EMAIL = "coach@example.com";
  session.email = "coach@example.com";
  sent.length = followUps.length = tags.length = 0;
  clientId = await newClient();
});
afterAll(clearBookings);

const balance = async () =>
  (await getClientBalance(clientId, new Date())).remaining;

describe("the coach cancelling a session", () => {
  test("returns the credit, refreshes open times and emails the client", async () => {
    const pack = await buy(clientId);
    const bookingId = await book(clientId, pack, { startsAt: tomorrow() });

    expect(await cancelSession({ bookingId, returnCredit: true })).toEqual({
      ok: true,
      alreadyCancelled: false,
    });
    await Promise.all(followUps);

    expect(await balance()).toBe(8);
    expect(tags).toEqual([CACHE_TAGS.availability]);
    expect(sent).toEqual([
      expect.objectContaining({
        to: "jordan@example.com",
        replyTo: "coach@example.com",
        idempotencyKey: `cancelled-${bookingId}`,
        react: expect.objectContaining({
          props: expect.objectContaining({ credit: "returned" }),
        }),
      }),
    ]);
  });

  test("can keep the credit instead", async () => {
    const pack = await buy(clientId);
    const bookingId = await book(clientId, pack, { startsAt: tomorrow() });
    await cancelSession({ bookingId, returnCredit: false });
    await Promise.all(followUps);
    expect(await balance()).toBe(7);
    expect(sent[0].react.props).toMatchObject({ credit: "used" });
  });

  test("doesn't promise a credit on a refunded pack", async () => {
    const pack = await buy(clientId, { status: "refunded" });
    const bookingId = await book(clientId, pack, { startsAt: tomorrow() });
    await cancelSession({ bookingId, returnCredit: true });
    await Promise.all(followUps);
    expect(sent[0].react.props).toMatchObject({ credit: "none" });
  });

  test("a double submit emails once", async () => {
    const bookingId = await book(clientId, null, { startsAt: tomorrow() });
    const input = { bookingId, returnCredit: true };
    const results = await Promise.all([
      cancelSession(input),
      cancelSession(input),
    ]);
    expect(results).toContainEqual({ ok: true, alreadyCancelled: true });
    expect(results).toContainEqual({ ok: true, alreadyCancelled: false });
    expect(followUps).toHaveLength(1);
  });

  test("a past session is refused", async () => {
    const bookingId = await book(clientId, null, {
      startsAt: new Date(Date.now() - 60_000),
    });
    expect(await cancelSession({ bookingId, returnCredit: true })).toEqual({
      ok: false,
      error: expect.stringContaining("already started"),
    });
    expect(followUps).toHaveLength(0);
  });

  test.each([null, "client@example.com"])("is refused to %s", async (email) => {
    const pack = await buy(clientId);
    const bookingId = await book(clientId, pack, { startsAt: tomorrow() });
    session.email = email;
    expect(
      await cancelSession({ bookingId, returnCredit: true }),
    ).toMatchObject({ ok: false });
    expect(await balance()).toBe(7);
  });

  test.each([
    undefined,
    { bookingId: "1", returnCredit: true },
    { bookingId: randomUUID() },
    { bookingId: randomUUID(), returnCredit: "yes" },
    { bookingId: randomUUID(), returnCredit: true, force: true },
  ])("refuses malformed input %#", async (input) => {
    expect(await cancelSession(input)).toEqual({
      ok: false,
      error: "Check the session and try again.",
    });
  });
});
