import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { moveSession } from "@/app/admin/bookings/actions";
import { bookSession } from "@/app/portal/book/actions";
import {
  cancelMySession,
  rescheduleMySession,
} from "@/app/portal/sessions/actions";
import { getClientBalance, getPurchaseBalance } from "@/data/booking/balance";
import { ensureClientForUser, upsertClientForContact } from "@/data/clients";
import { getBookingDays } from "@/data/queries";
import { getDb, schema } from "@/db";
import type { Email } from "@/lib/email";
import { book, buy, clearBookings } from "./support/rows";

// A client cancelling and moving their own sessions from the portal, and the
// coach moving any of them: the real server actions over the ephemeral DB, on
// the real clock. Sign-in, email delivery and Next's request scope are replaced.

const { sent, followUps, tags, session } = vi.hoisted(() => ({
  sent: [] as Email[],
  followUps: [] as Promise<void>[],
  tags: [] as string[],
  session: { userId: null as string | null, coach: false },
}));
vi.mock("@/lib/email", () => ({
  sendEmail: async (email: Email) => void sent.push(email),
}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => void followUps.push(task()),
}));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  updateTag: (tag: string) => void tags.push(tag),
  revalidatePath: () => {},
}));
vi.mock("@/lib/auth/session", () => ({
  requireClient: async () => {
    if (!session.userId) throw new Error("redirect:/login");
    return { id: session.userId, email: null, isOwner: false };
  },
  getSessionUser: async () =>
    session.coach ? { email: "coach@example.com" } : null,
}));

const { bookings } = schema;
const HOUR = 60 * 60 * 1000;
const fromNow = (hours: number) => new Date(Date.now() + hours * HOUR);

async function signIn() {
  const contact = {
    email: `changes-${randomUUID()}@example.com`,
    name: "Jordan Smith",
    phone: "6025550100",
  };
  await upsertClientForContact(getDb(), contact);
  const userId = randomUUID();
  const client = await ensureClientForUser({ id: userId, ...contact });
  session.userId = userId;
  return { ...client, userId, as: () => void (session.userId = userId) };
}

/** Every open hour-long start, well clear of the late-cancel window. */
async function allOpenSlots(): Promise<Date[]> {
  return (await getBookingDays([60]))[60]
    .flatMap((day) => day.slots.filter((slot) => !slot.taken))
    .map((slot) => new Date(slot.startsAt))
    .filter((at) => at > fromNow(30));
}

/** Open starts far enough apart that booking one never blocks the next. */
async function openSlots(): Promise<Date[]> {
  const spaced: Date[] = [];
  for (const at of await allOpenSlots()) {
    const last = spaced.at(-1);
    if (!last || at.getTime() - last.getTime() >= 2 * HOUR) spaced.push(at);
  }
  return spaced;
}

const read = async (id: string) =>
  (await getDb().select().from(bookings).where(eq(bookings.id, id)))[0];
const remaining = async (purchaseId: string) =>
  (await getPurchaseBalance(purchaseId, new Date()))!.remaining;
const settle = () => Promise.all(followUps);
const recipients = () => sent.map((email) => email.to).sort();

beforeEach(async () => {
  await clearBookings();
  process.env.OWNER_EMAIL = "coach@example.com";
  sent.length = followUps.length = tags.length = 0;
  session.userId = null;
  session.coach = false;
});
afterAll(clearBookings);

describe("a client cancelling", () => {
  test("before the window frees the slot, returns the credit and tells both", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const [startsAt] = await openSlots();
    const bookingId = await book(client.id, pack, {
      startsAt,
      contactEmail: client.email,
    });

    expect(await cancelMySession({ bookingId })).toEqual({
      ok: true,
      outcome: "credit-back",
      alreadyCancelled: false,
    });
    await settle();

    expect(await remaining(pack)).toBe(8);
    expect(await read(bookingId)).toMatchObject({
      status: "cancelled",
      creditConsumed: false,
    });
    expect((await allOpenSlots()).map(String)).toContain(String(startsAt));
    expect(tags).toEqual(["availability"]);
    expect(recipients()).toEqual(["coach@example.com", client.email].sort());
  });

  test("inside the window uses the session up", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const bookingId = await book(client.id, pack, { startsAt: fromNow(3) });

    expect(await cancelMySession({ bookingId })).toMatchObject({
      ok: true,
      outcome: "credit-used",
    });
    expect(await remaining(pack)).toBe(7);
    expect(await read(bookingId)).toMatchObject({
      status: "cancelled",
      creditConsumed: true,
    });
  });

  test("a kickoff call has no credit, so it only frees the time", async () => {
    const client = await signIn();
    const bookingId = await book(client.id, null, {
      serviceId: "online",
      startsAt: fromNow(3),
    });
    expect(await cancelMySession({ bookingId })).toMatchObject({
      ok: true,
      outcome: "slot-only",
    });
    expect(await read(bookingId)).toMatchObject({ creditConsumed: false });
  });

  test("a single comes back as credit the client can book again", async () => {
    const client = await signIn();
    const single = await buy(client.id, {
      serviceId: "one-to-one",
      sessions: 1,
      expiresAt: null,
    });
    const [first, second] = await openSlots();
    const bookingId = await book(client.id, single, {
      serviceId: "one-to-one",
      startsAt: first,
    });

    await cancelMySession({ bookingId });
    expect(await remaining(single)).toBe(1);
    expect(await bookSession({ startsAt: second.toISOString() })).toMatchObject(
      { ok: true },
    );
    expect(await remaining(single)).toBe(0);
  });

  test("can't touch another client's booking", async () => {
    const owner = await signIn();
    const pack = await buy(owner.id);
    const bookingId = await book(owner.id, pack, { startsAt: fromNow(48) });
    await signIn();

    expect(await cancelMySession({ bookingId })).toEqual({
      ok: false,
      error: "This session isn't on your calendar any more.",
    });
    expect(await read(bookingId)).toMatchObject({ status: "confirmed" });
    expect(sent).toEqual([]);
  });

  test("a double submit cancels once and emails once", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const bookingId = await book(client.id, pack, { startsAt: fromNow(48) });

    const results = await Promise.all([
      cancelMySession({ bookingId }),
      cancelMySession({ bookingId }),
    ]);
    await settle();

    expect(results).toEqual(
      expect.arrayContaining([
        { ok: true, outcome: "credit-back", alreadyCancelled: false },
        { ok: true, outcome: "credit-back", alreadyCancelled: true },
      ]),
    );
    expect(sent).toHaveLength(2);
    expect(await remaining(pack)).toBe(8);
  });

  test("cancelling and rebooking at once never spends one credit twice", async () => {
    const client = await signIn();
    const pack = await buy(client.id, { sessions: 1 });
    const [first, second] = await openSlots();
    const bookingId = await book(client.id, pack, { startsAt: first });

    const [cancelled, booked] = await Promise.all([
      cancelMySession({ bookingId }),
      bookSession({ startsAt: second.toISOString() }),
    ]);

    expect(cancelled).toMatchObject({ ok: true, outcome: "credit-back" });
    const live = await getDb()
      .select()
      .from(bookings)
      .where(eq(bookings.status, "confirmed"));
    // Booked after the cancel, or refused before it: never both live.
    expect(live).toHaveLength(booked.ok ? 1 : 0);
    expect(await remaining(pack)).toBe(booked.ok ? 0 : 1);
  });

  test("someone else can take the freed time, never both at once", async () => {
    const owner = await signIn();
    const pack = await buy(owner.id);
    const [startsAt] = await openSlots();
    const bookingId = await book(owner.id, pack, { startsAt });
    const other = await signIn();
    await buy(other.id);

    owner.as();
    const cancelling = cancelMySession({ bookingId });
    other.as();
    const [cancelled, booked] = await Promise.all([
      cancelling,
      bookSession({ startsAt: startsAt.toISOString() }),
    ]);

    expect(cancelled).toMatchObject({ ok: true });
    const live = await getDb()
      .select()
      .from(bookings)
      .where(eq(bookings.status, "confirmed"));
    expect(live).toHaveLength(booked.ok ? 1 : 0);
  });
});

describe("a client moving a session", () => {
  test("goes to an open time, keeps its purchase and frees the old one", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const [from, to] = await openSlots();
    const bookingId = await book(client.id, pack, {
      startsAt: from,
      contactEmail: client.email,
    });

    expect(
      await rescheduleMySession({ bookingId, startsAt: to.toISOString() }),
    ).toEqual({ ok: true });
    await settle();

    expect(await read(bookingId)).toMatchObject({
      status: "confirmed",
      purchaseId: pack,
      startsAt: to,
      endsAt: new Date(to.getTime() + HOUR),
    });
    expect(await remaining(pack)).toBe(7);
    const open = (await allOpenSlots()).map(String);
    expect(open).toContain(String(from));
    expect(open).not.toContain(String(to));
    expect(tags).toEqual(["availability"]);
    expect(recipients()).toEqual(["coach@example.com", client.email].sort());
    expect(
      sent.find((email) => email.to === client.email)?.attachments,
    ).toHaveLength(1);
  });

  test("can move by half an hour, inside its own buffer", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const slots = await allOpenSlots();
    const from = slots.find((at) =>
      slots.some((other) => other.getTime() === at.getTime() + HOUR / 2),
    )!;
    const to = new Date(from.getTime() + HOUR / 2);
    const bookingId = await book(client.id, pack, { startsAt: from });

    expect(
      await rescheduleMySession({ bookingId, startsAt: to.toISOString() }),
    ).toEqual({ ok: true });
    expect(await read(bookingId)).toMatchObject({ startsAt: to });
  });

  test("is refused inside the window", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const [to] = await openSlots();
    const bookingId = await book(client.id, pack, { startsAt: fromNow(3) });

    expect(
      await rescheduleMySession({ bookingId, startsAt: to.toISOString() }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/window/) });
    expect(await read(bookingId)).toMatchObject({ startsAt: fromNowish(3) });
  });

  test("can't go past the pack's expiry", async () => {
    const client = await signIn();
    const slots = await openSlots();
    const from = slots[0];
    const to = slots[slots.length - 1];
    const pack = await buy(client.id, { expiresAt: to });
    const bookingId = await book(client.id, pack, { startsAt: from });

    expect(
      await rescheduleMySession({ bookingId, startsAt: to.toISOString() }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/expire/) });
  });

  test("can't move another client's booking", async () => {
    const owner = await signIn();
    const pack = await buy(owner.id);
    const [from, to] = await openSlots();
    const bookingId = await book(owner.id, pack, { startsAt: from });
    await signIn();

    expect(
      await rescheduleMySession({ bookingId, startsAt: to.toISOString() }),
    ).toMatchObject({ ok: false });
    expect(await read(bookingId)).toMatchObject({ startsAt: from });
  });

  test("two clients racing for one time: one gets it", async () => {
    const [a, b] = [await signIn(), await signIn()];
    const [slotA, slotB, target] = await openSlots();
    const bookingA = await book(a.id, await buy(a.id), { startsAt: slotA });
    const bookingB = await book(b.id, await buy(b.id), { startsAt: slotB });

    a.as();
    const movingA = rescheduleMySession({
      bookingId: bookingA,
      startsAt: target.toISOString(),
    });
    b.as();
    const results = await Promise.all([
      movingA,
      rescheduleMySession({
        bookingId: bookingB,
        startsAt: target.toISOString(),
      }),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results).toContainEqual({
      ok: false,
      error: "That time was just taken. Pick another one.",
    });
  });

  test("a double submit moves once and emails once", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const [from, to] = await openSlots();
    const bookingId = await book(client.id, pack, { startsAt: from });
    const move = { bookingId, startsAt: to.toISOString() };

    const results = await Promise.all([
      rescheduleMySession(move),
      rescheduleMySession(move),
    ]);
    await settle();

    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(sent).toHaveLength(2);
    expect(await read(bookingId)).toMatchObject({ startsAt: to });
  });
});

describe("the coach moving a session", () => {
  test("works inside the window too", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const [to] = await openSlots();
    const bookingId = await book(client.id, pack, { startsAt: fromNow(3) });
    session.coach = true;

    expect(
      await moveSession({ bookingId, startsAt: to.toISOString() }),
    ).toEqual({ ok: true });
    await settle();

    expect(await read(bookingId)).toMatchObject({ startsAt: to });
    expect(await getClientBalance(client.id, new Date())).toMatchObject({
      remaining: 7,
    });
    expect(sent.map((email) => email.subject)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^New time/)]),
    );
  });

  test("needs the coach", async () => {
    const client = await signIn();
    const pack = await buy(client.id);
    const [from, to] = await openSlots();
    const bookingId = await book(client.id, pack, { startsAt: from });

    expect(
      await moveSession({ bookingId, startsAt: to.toISOString() }),
    ).toMatchObject({ ok: false });
    expect(await read(bookingId)).toMatchObject({ startsAt: from });
  });
});

/** The booking `fromNow(hours)` made a moment ago, give or take the test's run. */
function fromNowish(hours: number) {
  return expect.toSatisfy(
    (at: Date) => Math.abs(at.getTime() - fromNow(hours).getTime()) < 60_000,
  );
}
