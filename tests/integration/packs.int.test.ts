import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import { startCheckout } from "@/data/booking/checkout";
import { processStripeEvent } from "@/data/booking/webhook";
import { getBookingDays } from "@/data/queries";
import { getDb, schema } from "@/db";
import { startStripeStub, type StripeStub } from "../support/stripe-stub";

// Buying a pack: the same Checkout and webhook path as a single session.

const { bookings, purchases, services } = schema;
const DAY = 24 * 60 * 60 * 1000;
let stripe: StripeStub;
let original: (typeof services.$inferSelect)[];

const editService = (
  id: string,
  patch: Partial<typeof services.$inferInsert>,
) => getDb().update(services).set(patch).where(eq(services.id, id));

async function openSlots(): Promise<string[]> {
  const days = (await getBookingDays([60]))[60];
  return days.flatMap((day) =>
    day.slots.filter((slot) => !slot.taken).map((slot) => slot.startsAt),
  );
}

async function start(serviceId: string, startsAt?: string) {
  return startCheckout({
    serviceId,
    startsAt: startsAt ?? (await openSlots())[0],
    name: "Jordan Smith",
    email: `pack-${randomUUID()}@example.com`,
    phone: "(602) 555-0100",
    goal: "Build strength",
    notes: "",
    agreed: true,
  });
}

async function checkout(serviceId: string) {
  const result = await start(serviceId);
  if (!result.ok) throw new Error(result.error);
  return { ...result, sessionId: result.url.split("/").at(-1)! };
}

/** Pays, and applies the webhook without its emails. */
async function pay(sessionId: string) {
  stripe.markPaid(sessionId);
  const { body } = stripe.webhook("checkout.session.completed", sessionId);
  await processStripeEvent(JSON.parse(body));
  const [purchase] = await getDb()
    .select()
    .from(purchases)
    .where(eq(purchases.stripeCheckoutSessionId, sessionId));
  return purchase;
}

beforeAll(async () => {
  expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  stripe = await startStripeStub({ webhookSecret: "whsec_packs" });
  process.env.STRIPE_API_BASE_URL = stripe.url;
  original = await getDb().select().from(services);
});

beforeEach(async () => {
  await getDb().delete(bookings);
  await getDb().delete(purchases);
  for (const row of original) await editService(row.id, row);
});

afterAll(async () => {
  await getDb().delete(bookings);
  await getDb().delete(purchases);
  for (const row of original) await editService(row.id, row);
  await stripe.close();
  delete process.env.STRIPE_API_BASE_URL;
});

describe("buying a pack", () => {
  test.each([
    ["pack-8", 68000],
    ["semi-private", 32000],
  ])(
    "%s: one payment buys 8 sessions and books the first",
    async (serviceId, amount) => {
      const { sessionId, bookingId } = await checkout(serviceId);
      const purchase = await pay(sessionId);

      expect(purchase).toMatchObject({
        serviceId,
        sessions: 8,
        amountPaidCents: amount,
        status: "active",
        stripePaymentIntentId: expect.stringMatching(/^pi_/),
      });
      const days = (purchase.expiresAt!.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(59.9);
      expect(days).toBeLessThanOrEqual(60);

      const [booking] = await getDb()
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId));
      expect(booking).toMatchObject({
        status: "confirmed",
        purchaseId: purchase.id,
        clientId: purchase.clientId,
      });
    },
  );

  test("the customer gets what was on sale when checkout started", async () => {
    const { sessionId } = await checkout("pack-8");
    await editService("pack-8", {
      type: "sub",
      sessions: 4,
      minutes: 90,
      expiryDays: 0,
      priceCents: 100,
    });
    const purchase = await pay(sessionId);
    expect(purchase).toMatchObject({
      sessions: 8,
      minutes: 60,
      amountPaidCents: 68000,
    });
    const days = (purchase.expiresAt!.getTime() - Date.now()) / DAY;
    expect(Math.round(days)).toBe(60);
  });

  test("a checkout opened before terms were recorded uses the service", async () => {
    const { sessionId } = await checkout("pack-8");
    const { metadata } = stripe.sessions.get(sessionId)!;
    for (const key of Object.keys(metadata as object)) {
      if (key.startsWith("sold_")) {
        delete (metadata as Record<string, string>)[key];
      }
    }
    expect(await pay(sessionId)).toMatchObject({ sessions: 8 });
  });

  test("the first session has to start before the pack expires", async () => {
    await editService("pack-8", { expiryDays: 7 });
    const late = (await openSlots()).find(
      (slot) => new Date(slot).getTime() > Date.now() + 7 * DAY,
    )!;
    expect(await start("pack-8", late)).toMatchObject({
      ok: false,
      slotTaken: true,
      error: expect.stringContaining("within 7 days"),
    });
    expect(await getDb().select().from(bookings)).toEqual([]);
    expect((await start("pack-8")).ok).toBe(true);
  });

  test("a single session is one credit, whatever the service row says", async () => {
    await editService("one-to-one", { sessions: 3 });
    const { sessionId } = await checkout("one-to-one");
    expect(await pay(sessionId)).toMatchObject({ sessions: 1 });
  });
});
