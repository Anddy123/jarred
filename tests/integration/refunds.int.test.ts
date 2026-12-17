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
import { POST } from "@/app/api/stripe/webhook/route";
import { getPurchaseBalance } from "@/data/booking/balance";
import { startCheckout } from "@/data/booking/checkout";
import { getConfirmation } from "@/data/booking/confirmation";
import { getBookingDays } from "@/data/queries";
import { hasProgrammingAccess } from "@/data/subscription-access";
import { getClientSubscription } from "@/data/subscriptions";
import { getDb, schema } from "@/db";
import type { Email } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { startStripeStub, type StripeStub } from "../support/stripe-stub";

// Refunds made in Stripe, as signed webhooks against the ephemeral DB and local
// Supabase auth. Only email delivery is replaced.

const { sent, followUps } = vi.hoisted(() => ({
  sent: [] as Email[],
  followUps: [] as Promise<void>[],
}));
vi.mock("@/lib/email", () => ({
  sendEmail: async (email: Email) => void sent.push(email),
}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => void followUps.push(task()),
}));

const { bookings, purchases, clients, subscriptions, paymentRefunds } = schema;
const COACH = "coach@example.com";
const HOUR = 60 * 60 * 1000;
const run = randomUUID().slice(0, 8);
const emails: string[] = [];
let stripe: StripeStub;

async function clear() {
  await getDb().delete(subscriptions);
  await getDb().delete(bookings);
  await getDb().delete(purchases);
  await getDb().delete(paymentRefunds);
}

beforeAll(async () => {
  expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_integration";
  process.env.OWNER_EMAIL = COACH;
  stripe = await startStripeStub({ webhookSecret: "whsec_integration" });
  process.env.STRIPE_API_BASE_URL = stripe.url;
});

beforeEach(async () => {
  await clear();
  sent.length = 0;
  followUps.length = 0;
});

afterAll(async () => {
  await clear();
  await stripe.close();
  delete process.env.STRIPE_API_BASE_URL;
  const admin = createAdminClient().auth.admin;
  for (const client of await getDb().select().from(clients)) {
    if (client.userId && emails.includes(client.email)) {
      await admin.deleteUser(client.userId);
    }
  }
});

async function openSlots(): Promise<string[]> {
  const days = (await getBookingDays([60]))[60];
  return days.flatMap((day) =>
    day.slots.filter((slot) => !slot.taken).map((slot) => slot.startsAt),
  );
}

/** A checkout paid on Stripe, which the app hasn't heard about yet. */
async function payOnStripe(serviceId: string) {
  const email = `refund-${run}-${emails.length}@example.com`;
  emails.push(email);
  const startsAt = (await openSlots())[0];
  const result = await startCheckout({
    serviceId,
    startsAt,
    name: "Jordan Smith",
    email,
    phone: "(602) 555-0100",
    goal: "Build strength",
    notes: "",
    agreed: true,
  });
  if (!result.ok) throw new Error(result.error);
  const sessionId = result.url.split("/").at(-1)!;
  const session = stripe.markPaid(sessionId);
  return {
    email,
    startsAt,
    sessionId,
    bookingId: result.bookingId,
    session,
    paymentIntent: session.payment_intent as string,
    total: session.amount_total as number,
  };
}

async function deliver(message: { body: string; signature: string }) {
  const response = await POST(
    new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": message.signature },
      body: message.body,
    }),
  );
  expect(response.status).toBe(200);
  await Promise.all(followUps);
}

const completeCheckout = (sessionId: string) =>
  deliver(stripe.webhook("checkout.session.completed", sessionId));

async function purchaseOf(sessionId: string) {
  const [row] = await getDb()
    .select()
    .from(purchases)
    .where(eq(purchases.stripeCheckoutSessionId, sessionId));
  return row;
}

/** A settled sale. Its receipt emails are dropped from `sent`. */
async function buy(serviceId: string) {
  const paid = await payOnStripe(serviceId);
  await completeCheckout(paid.sessionId);
  sent.length = 0;
  return { ...paid, purchase: await purchaseOf(paid.sessionId) };
}

const seconds = (offset = 0) => Math.floor(Date.now() / 1000) + offset;

interface Charged {
  paymentIntent: string | null;
  total: number;
  customer?: string | null;
}

const chargeRefunded = (
  { paymentIntent, total, customer = null }: Charged,
  refunded = total,
  created = seconds(),
) =>
  stripe.webhookFor(
    "charge.refunded",
    {
      id: "ch_test",
      object: "charge",
      amount: total,
      amount_refunded: refunded,
      refunded: refunded === total,
      payment_intent: paymentIntent,
      customer,
    },
    created,
  );

const refundFailed = (
  { paymentIntent, total, customer = null }: Charged,
  { created = seconds(10), type = "refund.failed", status = "failed" } = {},
) =>
  stripe.webhookFor(
    type,
    {
      id: `re_${randomUUID()}`,
      object: "refund",
      amount: total,
      status,
      payment_intent: paymentIntent,
      customer,
    },
    created,
  );

async function bookAgainst(
  purchase: typeof purchases.$inferSelect,
  startsAt: Date,
) {
  const [row] = await getDb()
    .insert(bookings)
    .values({
      clientId: purchase.clientId,
      serviceId: purchase.serviceId,
      purchaseId: purchase.id,
      contactName: "Jordan Smith",
      contactEmail: "jordan@example.com",
      contactPhone: "(602) 555-0100",
      goal: "Build strength",
      startsAt,
      endsAt: new Date(startsAt.getTime() + HOUR),
      status: "confirmed",
    })
    .returning({ id: bookings.id });
  return row.id;
}

async function statusOf(bookingId: string) {
  const [row] = await getDb()
    .select({ status: bookings.status })
    .from(bookings)
    .where(eq(bookings.id, bookingId));
  return row.status;
}

const remaining = async (purchaseId: string) =>
  (await getPurchaseBalance(purchaseId, new Date()))?.remaining;

describe("a full refund", () => {
  test("takes back a pack's credits and frees its future slots", async () => {
    const pack = await buy("pack-8");
    const other = await buy("pack-8");
    const done = await bookAgainst(
      pack.purchase,
      new Date(Date.now() - 24 * HOUR),
    );
    const next = (await openSlots()).at(-1)!;
    const upcoming = await bookAgainst(pack.purchase, new Date(next));
    expect(await remaining(pack.purchase.id)).toBe(5);

    await deliver(chargeRefunded(pack));

    expect((await purchaseOf(pack.sessionId)).status).toBe("refunded");
    expect(await remaining(pack.purchase.id)).toBe(0);
    expect(await statusOf(pack.bookingId)).toBe("cancelled");
    expect(await statusOf(upcoming)).toBe("cancelled");
    expect(await statusOf(done)).toBe("confirmed");
    const open = await openSlots();
    expect(open).toContain(pack.startsAt);
    expect(open).toContain(next);

    expect(await statusOf(other.bookingId)).toBe("confirmed");
    expect(await remaining(other.purchase.id)).toBe(7);
  });

  test("cancels a single session, and the page says so", async () => {
    const single = await buy("one-to-one");
    await deliver(chargeRefunded(single));
    expect(await statusOf(single.bookingId)).toBe("cancelled");
    expect((await getConfirmation(single.sessionId))?.status).toBe("closed");
  });

  test("tells the client and the coach which sessions went", async () => {
    const pack = await buy("pack-8");
    await deliver(chargeRefunded(pack));

    expect(sent.map(({ to }) => to).sort()).toEqual([COACH, pack.email].sort());
    const toClient = sent.find(({ to }) => to === pack.email)!;
    expect(toClient.react.props).toMatchObject({
      clientName: "Jordan Smith",
      cancelled: [expect.stringMatching(/ at /)],
    });
  });

  test("with nothing left to cancel only tells the coach", async () => {
    const single = await buy("one-to-one");
    await getDb()
      .update(bookings)
      .set({
        startsAt: new Date(Date.now() - 2 * HOUR),
        endsAt: new Date(Date.now() - HOUR),
      })
      .where(eq(bookings.id, single.bookingId));
    await deliver(chargeRefunded(single));
    expect(await statusOf(single.bookingId)).toBe("confirmed");
    expect(await remaining(single.purchase.id)).toBe(0);
    expect(sent.map(({ to }) => to)).toEqual([COACH]);
  });

  test("delivered twice, or reported twice, happens once", async () => {
    const pack = await buy("pack-8");
    const event = chargeRefunded(pack);
    await deliver(event);
    await deliver(event);
    await deliver(chargeRefunded(pack, pack.total, seconds(5)));
    expect(sent).toHaveLength(2);
  });

  test("of a sale whose slot was lost closes it", async () => {
    const single = await payOnStripe("one-to-one");
    await getDb()
      .update(bookings)
      .set({ holdExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(bookings.id, single.bookingId));
    await payOnStripe("one-to-one"); // Takes the slot.
    await completeCheckout(single.sessionId);
    expect((await getConfirmation(single.sessionId))?.status).toBe("slot-lost");
    await deliver(chargeRefunded(single));
    expect((await getConfirmation(single.sessionId))?.status).toBe("closed");
  });
});

describe("a partial refund", () => {
  test("changes nothing and alerts the coach", async () => {
    const pack = await buy("pack-8");
    await deliver(chargeRefunded(pack, 10000));
    expect((await purchaseOf(pack.sessionId)).status).toBe("active");
    expect(await remaining(pack.purchase.id)).toBe(7);
    expect(await statusOf(pack.bookingId)).toBe("confirmed");
    expect(sent.map(({ to }) => to)).toEqual([COACH]);
    expect(sent[0].subject).toMatch(/partial/i);
  });

  test("counts as full once the rest is refunded, in either order", async () => {
    const pack = await buy("pack-8");
    await deliver(chargeRefunded(pack, pack.total, seconds(5)));
    await deliver(chargeRefunded(pack, 10000, seconds()));
    expect((await purchaseOf(pack.sessionId)).status).toBe("refunded");
    expect(sent).toHaveLength(2);
  });
});

describe("a refund that arrives before the sale", () => {
  test("leaves the purchase refunded and the slot free", async () => {
    const pack = await payOnStripe("pack-8");
    await deliver(chargeRefunded(pack));
    await completeCheckout(pack.sessionId);

    const purchase = await purchaseOf(pack.sessionId);
    expect(purchase.status).toBe("refunded");
    expect(await remaining(purchase.id)).toBe(0);
    expect(await statusOf(pack.bookingId)).toBe("cancelled");
    expect(await openSlots()).toContain(pack.startsAt);
    // Nobody is told "You're booked".
    expect(sent.map(({ subject }) => subject).join()).not.toMatch(
      /booked|new/i,
    );
    expect(sent.map(({ to }) => to).sort()).toEqual([COACH, pack.email].sort());
  });

  test("but was only partial confirms the booking and alerts the coach", async () => {
    const pack = await payOnStripe("pack-8");
    await deliver(chargeRefunded(pack, 10000));
    await completeCheckout(pack.sessionId);
    expect(await statusOf(pack.bookingId)).toBe("confirmed");
    expect(sent).toHaveLength(3);
    expect(sent.some(({ subject }) => /partial/i.test(subject))).toBe(true);
  });

  test("but failed since leaves a normal sale", async () => {
    const pack = await payOnStripe("pack-8");
    await deliver(chargeRefunded(pack));
    await deliver(refundFailed(pack));
    await completeCheckout(pack.sessionId);
    expect((await purchaseOf(pack.sessionId)).status).toBe("active");
    expect(await statusOf(pack.bookingId)).toBe("confirmed");
  });
});

describe("a refund that doesn't go through", () => {
  test.each([
    { type: "refund.failed", status: "failed" },
    { type: "refund.updated", status: "canceled" },
  ])("$type: gives the credits back, not the slots", async (how) => {
    const pack = await buy("pack-8");
    await deliver(chargeRefunded(pack));
    sent.length = 0;
    await deliver(refundFailed(pack, how));

    expect((await purchaseOf(pack.sessionId)).status).toBe("active");
    expect(await remaining(pack.purchase.id)).toBe(8);
    expect(await statusOf(pack.bookingId)).toBe("cancelled");
    expect(sent.map(({ to }) => to)).toEqual([COACH]);
    expect(sent[0].subject).toMatch(/failed/i);
  });

  test("a refund retried afterwards is final", async () => {
    const pack = await buy("pack-8");
    await deliver(chargeRefunded(pack));
    await deliver(refundFailed(pack));
    await deliver(chargeRefunded(pack, pack.total, seconds(20)));
    expect(await remaining(pack.purchase.id)).toBe(0);
  });

  test("the failure wins when the refund is reported after it", async () => {
    const pack = await buy("pack-8");
    await deliver(refundFailed(pack));
    await deliver(chargeRefunded(pack));
    expect((await purchaseOf(pack.sessionId)).status).toBe("active");
    expect(await statusOf(pack.bookingId)).toBe("confirmed");
  });

  test("other refund updates are ignored", async () => {
    const pack = await buy("pack-8");
    await deliver(chargeRefunded(pack));
    sent.length = 0;
    await deliver(
      refundFailed(pack, { type: "refund.updated", status: "succeeded" }),
    );
    expect((await purchaseOf(pack.sessionId)).status).toBe("refunded");
    expect(sent).toEqual([]);
  });
});

describe("other refunds", () => {
  test("a subscription payment's changes no access and alerts the coach", async () => {
    const paid = await payOnStripe("online");
    await deliver(
      stripe.webhookFor(
        "customer.subscription.created",
        stripe.subscriptions.get(String(paid.session.subscription)),
      ),
    );
    await completeCheckout(paid.sessionId);
    sent.length = 0;

    const charge = {
      paymentIntent: "pi_from_an_invoice",
      total: paid.total,
      customer: String(paid.session.customer),
    };
    await deliver(chargeRefunded(charge));

    const [client] = await getDb()
      .select()
      .from(clients)
      .where(eq(clients.email, paid.email));
    const subscription = await getClientSubscription(client.id);
    expect(hasProgrammingAccess(subscription, new Date())).toBe(true);
    expect(await statusOf(paid.bookingId)).toBe("confirmed");
    expect(sent.map(({ to }) => to)).toEqual([COACH]);
    expect(JSON.stringify(sent[0].react.props)).toMatch(/cancel .* in Stripe/i);

    await deliver(refundFailed(charge));
    expect(sent).toHaveLength(2);
    expect(sent[1].subject).toMatch(/failed/i);
  });

  test("of payments this site didn't take are acknowledged and ignored", async () => {
    const pack = await buy("pack-8");
    await deliver(chargeRefunded({ paymentIntent: "pi_other", total: 500 }));
    await deliver(chargeRefunded({ paymentIntent: null, total: 500 }));
    expect((await purchaseOf(pack.sessionId)).status).toBe("active");
    expect(sent).toEqual([]);
  });
});
