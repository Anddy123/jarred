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
import { startCheckout } from "@/data/booking/checkout";
import { getConfirmation } from "@/data/booking/confirmation";
import { HOLD_MINUTES } from "@/data/booking/holds";
import type { BookingInput } from "@/data/booking/input";
import { processStripeEvent } from "@/data/booking/webhook";
import { getBookingDays } from "@/data/queries";
import { getDb, schema } from "@/db";
import type { Email } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { startStripeStub, type StripeStub } from "../support/stripe-stub";

// The whole path from "Pay" to a confirmed booking: the real Stripe SDK against
// the local stub, really signed webhooks, the ephemeral DB and local Supabase
// auth. Only email delivery is replaced.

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

const { bookings, purchases, clients, stripeEvents } = schema;
const run = randomUUID().slice(0, 8);
const emails: string[] = [];
let stripe: StripeStub;

function guest(): string {
  const email = `booking-${run}-${emails.length}@example.com`;
  emails.push(email);
  return email;
}

beforeAll(async () => {
  expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_integration";
  process.env.OWNER_EMAIL = "coach@example.com";
  stripe = await startStripeStub({ webhookSecret: "whsec_integration" });
  process.env.STRIPE_API_BASE_URL = stripe.url;
});

beforeEach(async () => {
  sent.length = 0;
  followUps.length = 0;
  await getDb().delete(bookings);
  await getDb().delete(purchases);
});

afterAll(async () => {
  await getDb().delete(bookings);
  await getDb().delete(purchases);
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

async function input(patch: Partial<BookingInput> = {}): Promise<BookingInput> {
  return {
    serviceId: "one-to-one",
    startsAt: (await openSlots())[0],
    name: "Jordan Smith",
    email: guest(),
    phone: "(602) 555-0100",
    goal: "Build strength",
    notes: "Old knee injury",
    agreed: true,
    ...patch,
  };
}

/** Starts a checkout and returns its Stripe session id. */
async function checkout(patch: Partial<BookingInput> = {}) {
  const details = await input(patch);
  const result = await startCheckout(details);
  if (!result.ok) throw new Error(result.error);
  return {
    ...details,
    bookingId: result.bookingId,
    sessionId: result.url.split("/").at(-1)!,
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
  await Promise.all(followUps);
  return response.status;
}

async function booking(id: string) {
  const [row] = await getDb()
    .select()
    .from(bookings)
    .where(eq(bookings.id, id));
  return row;
}

const lapseHold = (id: string) =>
  getDb()
    .update(bookings)
    .set({ holdExpiresAt: new Date(Date.now() - 1000) })
    .where(eq(bookings.id, id));

describe("starting a checkout", () => {
  test("holds the slot and charges the price in the database", async () => {
    const started = await checkout();

    const row = await booking(started.bookingId);
    expect(row.status).toBe("pending");
    const holdMinutes = (row.holdExpiresAt!.getTime() - Date.now()) / 60_000;
    expect(holdMinutes).toBeGreaterThan(HOLD_MINUTES - 1);
    expect(await openSlots()).not.toContain(started.startsAt);

    const sent = stripe.requests.get(started.sessionId)!;
    expect(sent["line_items[0][price_data][unit_amount]"]).toBe("9500");
    expect(sent.customer_email).toBe(started.email);
    // Nobody can still be paying once the slot is released.
    expect(Number(sent.expires_at) * 1000).toBeLessThan(
      row.holdExpiresAt!.getTime(),
    );
  });

  test("only one of two visitors racing for a slot gets it", async () => {
    const startsAt = (await openSlots())[0];
    const [first, second] = await Promise.all([
      input({ startsAt }).then((details) => startCheckout(details)),
      input({ startsAt }).then((details) => startCheckout(details)),
    ]);
    const lost = [first, second].filter((result) => !result.ok);
    expect(lost).toEqual([expect.objectContaining({ slotTaken: true })]);
  });

  test("the database itself refuses overlapping bookings", async () => {
    const { bookingId } = await checkout();
    const row = await booking(bookingId);
    await expect(
      getDb()
        .insert(bookings)
        .values({
          ...row,
          id: randomUUID(),
          stripeCheckoutSessionId: null,
          startsAt: new Date(row.startsAt.getTime() + 60_000),
        }),
    ).rejects.toMatchObject({
      cause: { constraint_name: "bookings_no_overlap" },
    });
  });

  test("refuses times that were never offered", async () => {
    const result = await startCheckout(
      await input({ startsAt: "2020-01-01T15:00:00.000Z" }),
    );
    expect(result).toMatchObject({ ok: false, slotTaken: true });
  });

  test.each(["pack-8", "semi-private", "online"])(
    "won't sell %s yet, and holds nothing",
    async (serviceId) => {
      const result = await startCheckout(await input({ serviceId }));
      expect(result).toMatchObject({
        ok: false,
        error: expect.stringContaining("can't be booked online yet"),
      });
      expect(await getDb().select().from(bookings)).toEqual([]);
    },
  );

  test("one email can't hold more than two slots", async () => {
    const email = guest();
    await checkout({ email });
    await checkout({ email });
    const third = await startCheckout(
      await input({ email: email.toUpperCase() }),
    );
    expect(third.ok).toBe(false);
  });

  test("coming back to change the booking frees the visitor's own hold", async () => {
    const first = await checkout();
    const again = await startCheckout(first, first.bookingId);
    expect(again.ok).toBe(true);
    expect((await booking(first.bookingId)).status).toBe("cancelled");
    expect(stripe.sessions.get(first.sessionId)?.status).toBe("expired");
  });

  test("frees the slot when Stripe can't be reached", async () => {
    const details = await input();
    process.env.STRIPE_API_BASE_URL = "http://127.0.0.1:9";
    process.env.STRIPE_SECRET_KEY += "_offline";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await startCheckout(details);
      expect(result.ok).toBe(false);
      expect(await openSlots()).toContain(details.startsAt);
    } finally {
      log.mockRestore();
      process.env.STRIPE_API_BASE_URL = stripe.url;
      process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY!.replace(
        "_offline",
        "",
      );
    }
  });
});

describe("the Stripe webhook", () => {
  test("a paid session confirms the booking and sets the client up", async () => {
    const started = await checkout();
    expect(await getConfirmation(started.sessionId)).toMatchObject({
      status: "processing",
    });

    stripe.markPaid(started.sessionId);
    expect(
      await deliver(
        stripe.webhook("checkout.session.completed", started.sessionId),
      ),
    ).toBe(200);

    const row = await booking(started.bookingId);
    expect(row).toMatchObject({ status: "confirmed", holdExpiresAt: null });
    const [purchase] = await getDb().select().from(purchases);
    expect(purchase).toMatchObject({
      id: row.purchaseId,
      clientId: row.clientId,
      sessions: 1,
      expiresAt: null,
      amountPaidCents: 9500,
      status: "active",
    });

    const [client] = await getDb()
      .select()
      .from(clients)
      .where(eq(clients.id, row.clientId!));
    expect(client).toMatchObject({ email: started.email, name: started.name });
    expect(client.userId).not.toBeNull();

    const [receipt, alert] = sent;
    expect(receipt.to).toBe(started.email);
    expect(receipt.attachments?.[0].content).toContain("BEGIN:VEVENT");
    expect(receipt.react.props).toMatchObject({
      amountPaid: "$95",
      slotKept: true,
      signInUrl: expect.stringContaining("/auth/confirm?token_hash="),
    });
    expect(alert.to).toBe("coach@example.com");

    const confirmation = await getConfirmation(started.sessionId);
    expect(confirmation?.status).toBe("confirmed");
    const exposed = JSON.stringify(confirmation);
    for (const secret of [started.name, started.email, "555", "knee"]) {
      expect(exposed).not.toContain(secret);
    }
  });

  test("redelivery and a second event for the same sale change nothing", async () => {
    const { sessionId } = await checkout();
    stripe.markPaid(sessionId);
    const message = stripe.webhook("checkout.session.completed", sessionId);
    await deliver(message);
    await deliver(message);
    await deliver(
      stripe.webhook("checkout.session.async_payment_succeeded", sessionId),
    );
    expect(await getDb().select().from(purchases)).toHaveLength(1);
    expect(sent).toHaveLength(2);
  });

  test("a forged or unsigned event is refused", async () => {
    const { sessionId, bookingId } = await checkout();
    const { body, signature } = stripe.webhook(
      "checkout.session.completed",
      sessionId,
    );
    expect(await deliver({ body: `${body} `, signature })).toBe(400);
    expect(await deliver({ body, signature: "" })).toBe(400);
    expect((await booking(bookingId)).status).toBe("pending");
  });

  test("an expired session frees the slot at once", async () => {
    const { sessionId, startsAt } = await checkout();
    await deliver(stripe.webhook("checkout.session.expired", sessionId));
    expect(await openSlots()).toContain(startsAt);
    expect((await getConfirmation(sessionId))?.status).toBe("closed");
  });

  test("an expiry arriving after the payment can't undo it", async () => {
    const { sessionId, bookingId } = await checkout();
    stripe.markPaid(sessionId);
    await deliver(stripe.webhook("checkout.session.completed", sessionId));
    await deliver(stripe.webhook("checkout.session.expired", sessionId));
    expect((await booking(bookingId)).status).toBe("confirmed");
  });

  test("a hold that lapses on its own frees the slot for someone else", async () => {
    const first = await checkout();
    await lapseHold(first.bookingId);
    expect(await openSlots()).toContain(first.startsAt);
    await checkout({ startsAt: first.startsAt });
    expect((await booking(first.bookingId)).status).toBe("cancelled");
  });

  test("a late payment still gets the slot if it is free", async () => {
    const { sessionId, bookingId } = await checkout();
    await lapseHold(bookingId);
    stripe.markPaid(sessionId);
    await deliver(stripe.webhook("checkout.session.completed", sessionId));
    expect((await booking(bookingId)).status).toBe("confirmed");
  });

  test("a late payment for a lost slot keeps the credit and tells the coach", async () => {
    const late = await checkout();
    await lapseHold(late.bookingId);
    const winner = await checkout({ startsAt: late.startsAt });

    stripe.markPaid(late.sessionId);
    await deliver(stripe.webhook("checkout.session.completed", late.sessionId));

    const row = await booking(late.bookingId);
    expect(row).toMatchObject({ status: "cancelled", creditConsumed: false });
    expect(row.purchaseId).not.toBeNull();
    expect((await booking(winner.bookingId)).status).toBe("pending");
    expect((await getConfirmation(late.sessionId))?.status).toBe("slot-lost");
    expect(sent.map((email) => email.subject)).toEqual([
      "Payment received: 1:1 Training session",
      "Needs a new time: Jordan Smith",
    ]);
  });

  test("a session that isn't paid yet confirms nothing", async () => {
    const { sessionId, bookingId } = await checkout();
    await deliver(stripe.webhook("checkout.session.completed", sessionId));
    expect((await booking(bookingId)).status).toBe("pending");
  });

  test("events the app doesn't use are acknowledged and not stored", async () => {
    const before = await getDb().$count(stripeEvents);
    const { sessionId } = await checkout();
    expect(await deliver(stripe.webhook("invoice.created", sessionId))).toBe(
      200,
    );
    expect(await getDb().$count(stripeEvents)).toBe(before);
  });

  test("a failed write leaves the event to be retried", async () => {
    const { sessionId, bookingId } = await checkout();
    const session = stripe.markPaid(sessionId);
    const { body } = stripe.webhook("checkout.session.completed", sessionId);
    const broken = JSON.parse(body);
    broken.data.object = { ...session, amount_total: 2 ** 40 };
    await expect(processStripeEvent(broken)).rejects.toThrow();

    await processStripeEvent(JSON.parse(body));
    expect((await booking(bookingId)).status).toBe("confirmed");
  });
});

describe("promo codes at checkout", () => {
  const promo = (discount: Record<string, string>) => {
    const coupon = stripe.promos.createCoupon({
      ...discount,
      ...(discount.amount_off && { currency: "usd" }),
    });
    return stripe.promos.createCode({
      code: `T-${randomUUID().slice(0, 8)}`,
      "promotion[type]": "coupon",
      "promotion[coupon]": coupon.id,
    });
  };

  async function payWith(code: string) {
    const started = await checkout();
    stripe.applyPromotionCode(started.sessionId, code);
    stripe.markPaid(started.sessionId);
    await deliver(
      stripe.webhook("checkout.session.completed", started.sessionId),
    );
    const [purchase] = await getDb().select().from(purchases);
    return { ...started, purchase };
  }

  test.each([
    [{ percent_off: "20" }, 7600, "$76"],
    [{ amount_off: "1550" }, 7950, "$79.50"],
  ])("%j off records what was actually paid", async (off, cents, shown) => {
    const { code, id } = promo(off);
    const { purchase, sessionId } = await payWith(code);
    expect(purchase).toMatchObject({
      amountPaidCents: cents,
      stripePaymentIntentId: expect.stringMatching(/^pi_/),
    });
    expect((await getConfirmation(sessionId))?.amountCents).toBe(cents);
    expect(sent[0].react.props).toMatchObject({ amountPaid: shown });
    expect(stripe.promos.codes.get(id)?.times_redeemed).toBe(1);
  });

  test("a 100%-off code books the session with nothing to charge", async () => {
    const { code } = promo({ percent_off: "100" });
    const { purchase, sessionId, bookingId } = await payWith(code);
    expect(stripe.sessions.get(sessionId)).toMatchObject({
      payment_status: "no_payment_required",
      payment_intent: null,
    });
    expect(purchase).toMatchObject({
      amountPaidCents: 0,
      stripePaymentIntentId: null,
      sessions: 1,
      status: "active",
    });
    expect((await booking(bookingId)).status).toBe("confirmed");
    expect(await getConfirmation(sessionId)).toMatchObject({
      status: "confirmed",
      amountCents: 0,
    });
    expect(sent[0].react.props).toMatchObject({ amountPaid: "$0" });
  });
});

test("editing a service during a checkout doesn't change what was bought", async () => {
  const { services } = schema;
  const started = await checkout();
  const same = eq(services.id, started.serviceId);
  await getDb()
    .update(services)
    .set({ type: "sub", sessions: 0, expiryDays: 1, live: false })
    .where(same);
  try {
    stripe.markPaid(started.sessionId);
    expect(
      await deliver(
        stripe.webhook("checkout.session.completed", started.sessionId),
      ),
    ).toBe(200);
    const [purchase] = await getDb().select().from(purchases);
    expect(purchase).toMatchObject({ sessions: 1, expiresAt: null });
  } finally {
    await getDb()
      .update(services)
      .set({ type: "single", sessions: 1, expiryDays: 0, live: true })
      .where(same);
  }
});

test("the confirmation lookup ignores anything that isn't a session id", async () => {
  for (const bad of [undefined, "", "cs_nope", "' or 1=1", ["cs_a", "cs_b"]]) {
    expect(await getConfirmation(bad)).toBeNull();
  }
});
