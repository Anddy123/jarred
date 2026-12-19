import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import {
  getClientBalance,
  getClientBalances,
  getPurchaseBalance,
  listPurchaseBalances,
  pickPurchaseToSpend,
} from "@/data/booking/balance";
import { lockCalendar } from "@/data/booking/calendar";
import { upsertClientForContact } from "@/data/clients";
import { getDb, schema } from "@/db";

// Balances over real rows. The spending rules themselves are covered by
// src/data/booking/balance-rules.test.ts.

const { bookings, purchases } = schema;
const HOUR = 60 * 60 * 1000;
const now = new Date("2027-01-10T12:00:00Z");
const inHours = (hours: number) => new Date(now.getTime() + hours * HOUR);
const inDays = (days: number) => inHours(days * 24);

let nextSlot = 0;
let clientId: string;

async function client(): Promise<string> {
  const row = await upsertClientForContact(getDb(), {
    email: `balance-${randomUUID()}@example.com`,
    name: "Jordan Smith",
    phone: "6025550100",
  });
  return row.id;
}

async function buy(
  patch: Partial<typeof purchases.$inferInsert> = {},
): Promise<string> {
  const [row] = await getDb()
    .insert(purchases)
    .values({
      clientId,
      serviceId: "pack-8",
      sessions: 8,
      minutes: 60,
      expiresAt: inDays(60),
      amountPaidCents: 68000,
      stripeCheckoutSessionId: `cs_${randomUUID()}`,
      ...patch,
    })
    .returning({ id: purchases.id });
  return row.id;
}

function bookingValues(
  purchaseId: string | null,
  patch: Partial<typeof bookings.$inferInsert> = {},
): typeof bookings.$inferInsert {
  const startsAt = inHours(24 + 2 * nextSlot++);
  return {
    clientId,
    serviceId: "pack-8",
    purchaseId,
    contactName: "Jordan Smith",
    contactEmail: "jordan@example.com",
    contactPhone: "6025550100",
    goal: "Build strength",
    startsAt,
    endsAt: new Date(startsAt.getTime() + HOUR),
    status: "confirmed",
    ...patch,
  };
}

const book = (...args: Parameters<typeof bookingValues>) =>
  getDb()
    .insert(bookings)
    .values(bookingValues(...args));

const clear = async () => {
  await getDb().delete(bookings);
  await getDb().delete(purchases);
};

beforeAll(() => {
  expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
});
beforeEach(async () => {
  await clear();
  nextSlot = 0;
  clientId = await client();
});
afterAll(clear);

describe("a purchase's balance", () => {
  test("counts confirmed, live-pending and late-cancelled bookings only", async () => {
    const pack = await buy();
    await book(pack);
    await book(pack, { status: "pending", holdExpiresAt: inHours(1) });
    await book(pack, { status: "cancelled", creditConsumed: true });
    // None of these use a session.
    await book(pack, { status: "pending", holdExpiresAt: now });
    await book(pack, { status: "cancelled" });
    await book(null);

    expect(await getPurchaseBalance(pack, now)).toEqual({
      purchaseId: pack,
      clientId,
      serviceId: "pack-8",
      serviceName: "8-session pack",
      minutes: 60,
      status: "active",
      sessions: 8,
      used: 3,
      remaining: 5,
      expiresAt: inDays(60),
      createdAt: expect.any(Date),
    });
  });

  test("is nothing once expired or refunded", async () => {
    const expired = await buy({ expiresAt: now });
    const refunded = await buy({ status: "refunded" });
    expect((await getPurchaseBalance(expired, now))?.remaining).toBe(0);
    expect((await getPurchaseBalance(refunded, now))?.remaining).toBe(0);
  });

  test("is null for a purchase that doesn't exist", async () => {
    expect(await getPurchaseBalance(randomUUID(), now)).toBeNull();
  });
});

describe("a client's balance", () => {
  test("adds up what can still be booked", async () => {
    const pack = await buy();
    await book(pack);
    await buy({ serviceId: "one-to-one", sessions: 1, expiresAt: null });
    await buy({ expiresAt: now });
    expect(await getClientBalance(clientId, now)).toEqual({
      remaining: 8,
      sessions: 9,
    });
    expect(await listPurchaseBalances(clientId, now)).toHaveLength(3);
  });

  test("a whole client list keeps each client's sessions apart", async () => {
    const first = clientId;
    await book(await buy());
    const second = (clientId = await client());
    await buy({ sessions: 4 });
    const nothing = await client();

    const balances = await getClientBalances([first, second, nothing], now);
    expect(Object.fromEntries(balances)).toEqual({
      [first]: { remaining: 7, sessions: 8 },
      [second]: { remaining: 4, sessions: 4 },
      [nothing]: { remaining: 0, sessions: 0 },
    });
    expect(await getClientBalances([], now)).toEqual(new Map());
  });
});

describe("picking the purchase to spend", () => {
  const pick = (startsAt: Date) =>
    getDb().transaction(async (tx) => {
      await lockCalendar(tx);
      const purchase = await pickPurchaseToSpend(tx, {
        clientId,
        startsAt,
        now,
      });
      return purchase?.purchaseId ?? null;
    });

  test("goes by expiry, skipping packs that lapse before the session", async () => {
    const never = await buy({ expiresAt: null });
    const later = await buy({ expiresAt: inDays(30) });
    const sooner = await buy({ expiresAt: inDays(10) });
    await buy({ expiresAt: inDays(5), status: "refunded" });

    expect(await pick(inDays(3))).toBe(sooner);
    expect(await pick(inDays(10))).toBe(later);
    expect(await pick(inDays(40))).toBe(never);
  });

  test("never spends another client's purchase or an expired one", async () => {
    await buy();
    clientId = await client();
    await buy({ expiresAt: now });
    expect(await pick(inDays(1))).toBeNull();
  });

  test("a single whose slot was lost is spendable until it is booked again", async () => {
    const single = await buy({
      serviceId: "one-to-one",
      sessions: 1,
      expiresAt: null,
    });
    await book(single, { status: "cancelled" });
    expect(await pick(inDays(1))).toBe(single);
    await book(single);
    expect(await pick(inDays(1))).toBeNull();
  });

  test("two bookings racing for the last session can't both have it", async () => {
    await buy({ sessions: 1 });
    const spend = () =>
      getDb().transaction(async (tx) => {
        await lockCalendar(tx);
        const values = bookingValues(null);
        const { startsAt } = values;
        const purchase = await pickPurchaseToSpend(tx, {
          clientId,
          startsAt,
          now,
        });
        if (!purchase) return false;
        await tx
          .insert(bookings)
          .values({ ...values, purchaseId: purchase.purchaseId });
        return true;
      });
    expect((await Promise.all([spend(), spend()])).sort()).toEqual([
      false,
      true,
    ]);
  });
});
