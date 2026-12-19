import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { bookSession } from "@/app/portal/book/actions";
import { getClientBalance } from "@/data/booking/balance";
import { listUpcomingSessions } from "@/data/booking/sessions";
import { ensureClientForUser, upsertClientForContact } from "@/data/clients";
import { getBookingDays } from "@/data/queries";
import { getDb, schema } from "@/db";
import type { Email } from "@/lib/email";

// Booking from the portal with sessions already paid for: the real server
// action over the ephemeral DB. Sign-in and email delivery are replaced, and
// Stripe isn't running at all.

const { sent, followUps, session, updateTag } = vi.hoisted(() => ({
  sent: [] as Email[],
  followUps: [] as Promise<void>[],
  session: { userId: null as string | null },
  updateTag: vi.fn(),
}));
vi.mock("@/lib/email", () => ({
  sendEmail: async (email: Email) => {
    if (email.to.startsWith("bounce-")) throw new Error("undeliverable");
    sent.push(email);
  },
}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => void followUps.push(task()),
}));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  updateTag,
}));
vi.mock("@/lib/auth/session", () => ({
  requireClient: async () => {
    if (!session.userId) throw new Error("redirect:/login");
    return { id: session.userId, email: null, isOwner: false };
  },
}));

const { bookings, purchases, services, subscriptions } = schema;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Signs in a new client who has bought before, so their details are on file. */
async function signIn(prefix = "portal") {
  const contact = {
    email: `${prefix}-${randomUUID()}@example.com`,
    name: "Jordan Smith",
    phone: "6025550100",
  };
  await upsertClientForContact(getDb(), contact);
  const userId = randomUUID();
  const client = await ensureClientForUser({ id: userId, ...contact });
  session.userId = userId;
  return { ...client, userId };
}

async function buy(
  clientId: string,
  patch: Partial<typeof purchases.$inferInsert> = {},
): Promise<string> {
  const [row] = await getDb()
    .insert(purchases)
    .values({
      clientId,
      serviceId: "pack-8",
      sessions: 8,
      minutes: 60,
      expiresAt: new Date(Date.now() + 60 * DAY),
      amountPaidCents: 68000,
      stripeCheckoutSessionId: `cs_${randomUUID()}`,
      ...patch,
    })
    .returning({ id: purchases.id });
  return row.id;
}

async function openSlots(minutes = 60): Promise<string[]> {
  return (await getBookingDays([minutes]))[minutes].flatMap((day) =>
    day.slots.filter((slot) => !slot.taken).map((slot) => slot.startsAt),
  );
}

const remaining = async (clientId: string) =>
  (await getClientBalance(clientId, new Date())).remaining;

const allBookings = () => getDb().select().from(bookings);

async function clear() {
  await getDb().delete(subscriptions);
  await getDb().delete(bookings);
  await getDb().delete(purchases);
}

beforeAll(() => {
  expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  process.env.OWNER_EMAIL = "coach@example.com";
});
beforeEach(async () => {
  sent.length = 0;
  followUps.length = 0;
  session.userId = null;
  updateTag.mockClear();
  await clear();
});
afterAll(clear);

describe("booking a session that is already paid for", () => {
  test("confirms it at once and uses one session of the pack", async () => {
    const client = await signIn();
    const purchaseId = await buy(client.id);
    const [startsAt] = await openSlots();

    const result = await bookSession({ startsAt });

    expect(result).toMatchObject({
      ok: true,
      booking: { serviceName: "8-session pack", startsAt, minutes: 60 },
    });
    expect(await allBookings()).toEqual([
      expect.objectContaining({
        clientId: client.id,
        purchaseId,
        serviceId: "pack-8",
        status: "confirmed",
        holdExpiresAt: null,
        stripeCheckoutSessionId: null,
        contactName: "Jordan Smith",
        contactEmail: client.email,
        contactPhone: "6025550100",
        startsAt: new Date(startsAt),
        endsAt: new Date(Date.parse(startsAt) + HOUR),
      }),
    ]);
    expect(await remaining(client.id)).toBe(7);
    expect(await openSlots()).not.toContain(startsAt);
    expect(updateTag).toHaveBeenCalledWith("availability");
  });

  test("tells the client and the coach, and says nothing about payment", async () => {
    const client = await signIn();
    await buy(client.id);
    await bookSession({ startsAt: (await openSlots())[0] });
    await Promise.all(followUps);

    expect(sent.map((email) => email.to).sort()).toEqual(
      ["coach@example.com", client.email].sort(),
    );
    const { render } = await import("@react-email/components");
    for (const email of sent) {
      const text = `${email.subject} ${await render(email.react)}`;
      expect(text).toContain("8-session pack");
      expect(text).not.toMatch(/payment|\bpaid\b|\$\d/i);
    }
    const receipt = sent.find((email) => email.to === client.email)!;
    expect(receipt.attachments?.[0].filename).toBe("session.ics");
  });

  test("stands even if the emails can't be sent", async () => {
    const client = await signIn("bounce");
    await buy(client.id);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await bookSession({ startsAt: (await openSlots())[0] });
    await Promise.all(followUps);
    expect(result.ok).toBe(true);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
    expect(await remaining(client.id)).toBe(7);
  });

  test("the length is the one sold, whatever the service says now", async () => {
    const client = await signIn();
    await getDb()
      .update(services)
      .set({ minutes: 30, live: false })
      .where(eq(services.id, "semi-private"));
    try {
      await buy(client.id, { serviceId: "semi-private", minutes: 90 });
      const [startsAt] = await openSlots(90);
      expect(await bookSession({ startsAt })).toMatchObject({
        ok: true,
        booking: { serviceName: "Semi-private pack", minutes: 90 },
      });
    } finally {
      await getDb()
        .update(services)
        .set({ minutes: 60, live: true })
        .where(eq(services.id, "semi-private"));
    }
  });

  test("a paid session whose time was lost can be booked again", async () => {
    const client = await signIn();
    const single = await buy(client.id, {
      serviceId: "one-to-one",
      sessions: 1,
      expiresAt: null,
    });
    const [lost, startsAt] = await openSlots();
    // What the webhook leaves behind: cancelled, with the credit unspent.
    await getDb()
      .insert(bookings)
      .values({
        clientId: client.id,
        purchaseId: single,
        serviceId: "one-to-one",
        contactName: "Jordan Smith",
        contactEmail: client.email,
        contactPhone: "6025550100",
        goal: "Build strength",
        startsAt: new Date(lost),
        endsAt: new Date(Date.parse(lost) + HOUR),
        status: "cancelled",
        holdExpiresAt: new Date(),
        cancelledAt: new Date(),
      });

    expect((await bookSession({ startsAt })).ok).toBe(true);
    expect(await remaining(client.id)).toBe(0);
  });
});

describe("what can't be booked", () => {
  async function refuses(startsAt: string, error: RegExp) {
    const before = (await allBookings()).length;
    expect(await bookSession({ startsAt })).toEqual({
      ok: false,
      error: expect.stringMatching(error),
    });
    expect(await allBookings()).toHaveLength(before);
    expect(followUps).toEqual([]);
  }

  test("anything without signing in", async () => {
    const [startsAt] = await openSlots();
    await expect(bookSession({ startsAt })).rejects.toThrow("/login");
  });

  test("a request with anything but a time in it", async () => {
    const client = await signIn();
    await buy(client.id);
    const [startsAt] = await openSlots();
    for (const bad of [
      null,
      {},
      { startsAt: "soon" },
      { startsAt, clientId: client.id },
    ]) {
      expect((await bookSession(bad)).ok).toBe(false);
    }
    expect(await allBookings()).toEqual([]);
  });

  test("a session once the pack is used up", async () => {
    const client = await signIn();
    await buy(client.id, { sessions: 1 });
    expect((await bookSession({ startsAt: (await openSlots())[0] })).ok).toBe(
      true,
    );
    followUps.length = 0;
    await refuses((await openSlots())[0], /no sessions/i);
  });

  test("a session on somebody else's pack", async () => {
    await buy((await signIn()).id);
    await signIn();
    await refuses((await openSlots())[0], /no sessions/i);
  });

  test("a session on a pack that has expired", async () => {
    const client = await signIn();
    await buy(client.id, { expiresAt: new Date(Date.now() - 1000) });
    await refuses((await openSlots())[0], /expired/i);
  });

  test("a session that would start after the pack expires", async () => {
    const client = await signIn();
    const slots = await openSlots();
    const late = slots.at(-1)!;
    await buy(client.id, { expiresAt: new Date(late) });
    await refuses(late, /expire/i);
    expect((await bookSession({ startsAt: slots[0] })).ok).toBe(true);
  });

  test("a time that isn't offered", async () => {
    const client = await signIn();
    await buy(client.id);
    await refuses("2020-01-01T15:00:00.000Z", /another/i);
    expect(await remaining(client.id)).toBe(8);
  });

  test("a session on a subscription, which buys programming", async () => {
    const client = await signIn();
    await getDb()
      .insert(subscriptions)
      .values({
        clientId: client.id,
        serviceId: "online",
        stripeSubscriptionId: `sub_${randomUUID()}`,
        stripeCustomerId: "cus_1",
        status: "active",
        paidThrough: new Date(Date.now() + 30 * DAY),
      });
    await refuses((await openSlots())[0], /no sessions/i);
  });
});

describe("two bookings at the same moment", () => {
  test("only one can have the last session", async () => {
    const client = await signIn();
    await buy(client.id, { sessions: 1 });
    const slots = await openSlots();
    const results = await Promise.all([
      bookSession({ startsAt: slots[0] }),
      bookSession({ startsAt: slots.at(-1)! }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await allBookings()).toHaveLength(1);
    expect(await remaining(client.id)).toBe(0);
  });

  test("only one client can have a time, and the other keeps the credit", async () => {
    const first = await signIn();
    await buy(first.id);
    const second = await signIn();
    await buy(second.id);
    const [startsAt] = await openSlots();
    const results = await Promise.all(
      [first, second].map(({ userId }) => {
        session.userId = userId;
        return bookSession({ startsAt });
      }),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([
      expect.objectContaining({ error: expect.stringMatching(/another/i) }),
    ]);
    expect((await remaining(first.id)) + (await remaining(second.id))).toBe(15);
  });

  test("a race for one time is settled by the calendar lock", async () => {
    const client = await signIn();
    await buy(client.id);
    const [startsAt] = await openSlots();
    const results = await Promise.all([
      bookSession({ startsAt }),
      bookSession({ startsAt }),
      bookSession({ startsAt }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await remaining(client.id)).toBe(7);
  });
});

describe("a client's upcoming sessions", () => {
  test("are the confirmed ones that haven't ended, soonest first", async () => {
    const client = await signIn();
    await buy(client.id);
    const slots = await openSlots();
    await bookSession({ startsAt: slots.at(-1)! });
    await bookSession({ startsAt: slots[0] });
    const [cancelled] = (await openSlots()).slice(-1);
    await bookSession({ startsAt: cancelled });
    await getDb()
      .update(bookings)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(bookings.startsAt, new Date(cancelled)));

    const upcoming = await listUpcomingSessions(client.id, new Date());
    expect(upcoming.map((item) => item.startsAt)).toEqual([
      slots[0],
      slots.at(-1),
    ]);
    const end = new Date(Date.parse(slots[0]) + HOUR);
    expect(await listUpcomingSessions(client.id, end)).toHaveLength(1);

    const other = await signIn();
    expect(await listUpcomingSessions(other.id, new Date())).toEqual([]);
  });
});
