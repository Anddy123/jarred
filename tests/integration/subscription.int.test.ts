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
import { openBillingPortal } from "@/app/portal/actions";
import { POST } from "@/app/api/stripe/webhook/route";
import { startCheckout } from "@/data/booking/checkout";
import { getConfirmation } from "@/data/booking/confirmation";
import type { BookingInput } from "@/data/booking/input";
import { getBookingDays } from "@/data/queries";
import { hasProgrammingAccess } from "@/data/subscription-access";
import { getClientSubscription } from "@/data/subscriptions";
import { getDb, schema } from "@/db";
import type { Email } from "@/lib/email";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  startStripeStub,
  type StripeStub,
  type StubSubscription,
} from "../support/stripe-stub";

// Online coaching from "Pay" to the Billing Portal: the real Stripe SDK against
// the local stub, signed webhooks, the ephemeral DB and local Supabase auth.

const { sent, followUps, session } = vi.hoisted(() => ({
  sent: [] as Email[],
  followUps: [] as Promise<void>[],
  session: { userId: null as string | null },
}));
vi.mock("@/lib/email", () => ({
  sendEmail: async (email: Email) => void sent.push(email),
}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => void followUps.push(task()),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("@/lib/auth/session", () => ({
  requireClient: async () => {
    if (!session.userId) throw new Error("redirect:/login");
    return { id: session.userId, email: null, isOwner: false };
  },
}));

const { bookings, purchases, clients, subscriptions } = schema;
const run = randomUUID().slice(0, 8);
const emails: string[] = [];
let stripe: StripeStub;

function guest(): string {
  const email = `sub-${run}-${emails.length}@example.com`;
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

async function clear() {
  await getDb().delete(subscriptions);
  await getDb().delete(bookings);
  await getDb().delete(purchases);
}

beforeEach(async () => {
  sent.length = 0;
  followUps.length = 0;
  session.userId = null;
  await clear();
});

afterAll(async () => {
  await clear();
  await stripe.close();
  delete process.env.STRIPE_API_BASE_URL;
  const admin = getSupabaseAdmin().auth.admin;
  for (const client of await getDb().select().from(clients)) {
    if (client.userId && emails.includes(client.email)) {
      await admin.deleteUser(client.userId);
    }
  }
});

async function input(patch: Partial<BookingInput> = {}): Promise<BookingInput> {
  const slots = (await getBookingDays([30]))[30].flatMap((day) =>
    day.slots.filter((slot) => !slot.taken),
  );
  return {
    serviceId: "online",
    startsAt: slots[0].startsAt,
    name: "Jordan Smith",
    email: guest(),
    phone: "(602) 555-0100",
    goal: "Build strength",
    notes: "",
    agreed: true,
    ...patch,
  };
}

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
  expect(response.status).toBe(200);
  await Promise.all(followUps);
}

/** Pays on Stripe, without telling the app yet. */
function payOnStripe(sessionId: string): StubSubscription {
  const paid = stripe.markPaid(sessionId);
  return stripe.subscriptions.get(String(paid.subscription))!;
}

const announce = (
  type: "created" | "updated" | "deleted",
  subscription: StubSubscription,
  created?: number,
) =>
  deliver(
    stripe.webhookFor(`customer.subscription.${type}`, subscription, created),
  );

const completeCheckout = (sessionId: string) =>
  deliver(stripe.webhook("checkout.session.completed", sessionId));

async function subscribe(patch: Partial<BookingInput> = {}) {
  const started = await checkout(patch);
  const subscription = payOnStripe(started.sessionId);
  await announce("created", subscription);
  await completeCheckout(started.sessionId);
  return { ...started, subscription };
}

async function clientByEmail(email: string) {
  const [row] = await getDb()
    .select()
    .from(clients)
    .where(eq(clients.email, email));
  return row;
}

/** What the portal would decide for this person. */
async function hasAccess(email: string, now = new Date()) {
  const client = await clientByEmail(email);
  return hasProgrammingAccess(await getClientSubscription(client.id, now), now);
}

async function statusOf(email: string) {
  const client = await clientByEmail(email);
  return (await getClientSubscription(client.id))?.status;
}

const seconds = (offset = 0) => Math.floor(Date.now() / 1000) + offset;

describe("starting a subscription", () => {
  test("opens a monthly Checkout at the price in the database", async () => {
    const { sessionId, bookingId, email } = await checkout();
    const request = stripe.requests.get(sessionId)!;
    expect(request).toMatchObject({
      mode: "subscription",
      customer_email: email,
      "line_items[0][price_data][unit_amount]": "19900",
      "line_items[0][price_data][recurring][interval]": "month",
      "subscription_data[metadata][booking_id]": bookingId,
    });
    // Never attach a guest to a customer they haven't proved is them.
    expect(request.customer).toBeUndefined();
  });

  test("a 100%-off code makes the first month free", async () => {
    const coupon = stripe.promos.createCoupon({ percent_off: "100" });
    stripe.promos.createCode({
      code: "FREE-MONTH",
      "promotion[type]": "coupon",
      "promotion[coupon]": coupon.id,
    });
    const { sessionId, email } = await checkout();
    stripe.applyPromotionCode(sessionId, "FREE-MONTH");
    await announce("created", payOnStripe(sessionId));
    await completeCheckout(sessionId);
    expect(stripe.sessions.get(sessionId)?.payment_status).toBe(
      "no_payment_required",
    );
    expect(await hasAccess(email)).toBe(true);
    expect(await getConfirmation(sessionId)).toMatchObject({
      status: "confirmed",
      amountCents: 0,
    });
    expect(sent[0].react.props).toMatchObject({
      amountPaid: "$0 for the first month",
    });
  });

  test("a live subscriber is refused, and nothing is held", async () => {
    const { email } = await subscribe();
    const before = await getDb().$count(bookings);
    const again = await startCheckout(
      await input({ email: email.toUpperCase() }),
    );
    expect(again).toMatchObject({ ok: false, slotTaken: false });
    expect(!again.ok && again.error).not.toMatch(/subscri|active|already/i);
    expect(await getDb().$count(bookings)).toBe(before);
  });

  test("a subscriber can still book a paid session", async () => {
    const { email } = await subscribe();
    const result = await startCheckout(
      await input({ email, serviceId: "one-to-one" }),
    );
    expect(result.ok).toBe(true);
  });

  test("the same person can't have two subscription checkouts open", async () => {
    const email = guest();
    await checkout({ email });
    expect((await startCheckout(await input({ email }))).ok).toBe(false);
  });

  test("someone whose subscription ended can subscribe again", async () => {
    const { email, subscription } = await subscribe();
    subscription.status = "canceled";
    await announce("deleted", subscription, seconds(5));
    const again = await subscribe({ email });
    expect(again.subscription.id).not.toBe(subscription.id);
    expect(await hasAccess(email)).toBe(true);
  });
});

describe("a paid subscription", () => {
  test("confirms the kickoff call with no purchase, and grants access", async () => {
    const { bookingId, sessionId, email } = await subscribe();

    const [booking] = await getDb()
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId));
    expect(booking).toMatchObject({ status: "confirmed", purchaseId: null });
    expect(await getDb().select().from(purchases)).toEqual([]);
    expect(await hasAccess(email)).toBe(true);
    expect((await clientByEmail(email)).userId).not.toBeNull();

    expect(await getConfirmation(sessionId)).toMatchObject({
      status: "confirmed",
      amountCents: 19900,
    });
    expect(sent[0].react.props).toMatchObject({
      amountPaid: "$199 for the first month",
      subscription: true,
    });
    expect(sent.map(({ to }) => to)).toEqual([email, "coach@example.com"]);
  });

  test("works when Checkout reports before the subscription does", async () => {
    const { sessionId, email } = await checkout();
    const subscription = payOnStripe(sessionId);
    await completeCheckout(sessionId);
    expect(await hasAccess(email)).toBe(true);

    await announce("created", subscription, seconds(-60));
    const client = await clientByEmail(email);
    const state = await getClientSubscription(client.id);
    expect(state?.currentPeriodEnd).toEqual(
      new Date(subscription.items.data[0].current_period_end * 1000),
    );
  });

  test("a cancellation that beats Checkout's event is not lost", async () => {
    const { sessionId, email } = await checkout();
    const subscription = payOnStripe(sessionId);
    subscription.status = "canceled";
    await announce("deleted", subscription);
    await completeCheckout(sessionId);
    expect(await statusOf(email)).toBe("canceled");
  });

  test("two success events for one sale send one set of emails", async () => {
    const { sessionId } = await subscribe();
    await deliver(
      stripe.webhook("checkout.session.async_payment_succeeded", sessionId),
    );
    expect(sent).toHaveLength(2);
    expect(await getDb().$count(subscriptions)).toBe(1);
  });

  test("a lost kickoff slot still starts the subscription", async () => {
    const late = await checkout();
    await getDb()
      .update(bookings)
      .set({ holdExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(bookings.id, late.bookingId));
    await checkout({ startsAt: late.startsAt });
    const subscription = payOnStripe(late.sessionId);
    await announce("created", subscription);
    await completeCheckout(late.sessionId);

    expect(await hasAccess(late.email)).toBe(true);
    expect((await getConfirmation(late.sessionId))?.status).toBe("slot-lost");
  });
});

test("a second live subscription is reported to the coach, not undone", async () => {
  const first = await checkout();
  // The first payment's webhook is so late that its hold has run out.
  await getDb()
    .update(bookings)
    .set({ holdExpiresAt: new Date(Date.now() - 1000) })
    .where(eq(bookings.id, first.bookingId));
  const firstSubscription = payOnStripe(first.sessionId);
  const second = await subscribe({ email: first.email });
  expect(sent).toHaveLength(2);
  sent.length = 0;

  await announce("created", firstSubscription);
  await completeCheckout(first.sessionId);

  const alert = sent.find(({ subject }) => /two subscriptions/i.test(subject));
  expect(alert?.to).toBe("coach@example.com");
  const details = JSON.stringify(alert?.react.props);
  expect(details).toContain(firstSubscription.id);
  expect(details).toContain(second.subscription.id);
  expect(await hasAccess(first.email)).toBe(true);
  // The receipt and the new-booking email still go out.
  expect(sent).toHaveLength(3);
});

describe("following Stripe", () => {
  test("cancelling at period end keeps access until then", async () => {
    const { email, subscription } = await subscribe();
    subscription.cancel_at_period_end = true;
    await announce("updated", subscription, seconds(5));
    const end = subscription.items.data[0].current_period_end * 1000;
    expect(await hasAccess(email, new Date(end - 1))).toBe(true);
    expect(await hasAccess(email, new Date(end))).toBe(false);
  });

  test("a cancel date at the period's end counts as the same thing", async () => {
    const { email, subscription } = await subscribe();
    const end = subscription.items.data[0].current_period_end;
    subscription.cancel_at = end;
    await announce("updated", subscription, seconds(5));
    expect(await hasAccess(email, new Date(end * 1000))).toBe(false);
  });

  test("an unpaid renewal doesn't buy the period it failed to pay for", async () => {
    const { email, subscription } = await subscribe();
    const [item] = subscription.items.data;
    const renewedAt = item.current_period_end;
    item.current_period_start = renewedAt;
    item.current_period_end = renewedAt + 30 * 24 * 60 * 60;
    subscription.status = "past_due";
    await announce("updated", subscription, seconds(5));
    expect(await hasAccess(email, new Date(renewedAt * 1000 - 1))).toBe(true);
    expect(await hasAccess(email, new Date(renewedAt * 1000))).toBe(false);

    subscription.status = "active";
    await announce("updated", subscription, seconds(10));
    expect(await hasAccess(email, new Date(renewedAt * 1000))).toBe(true);
  });

  test.each(["unpaid", "canceled"])(
    "when Stripe gives up on a renewal (%s), access stays ended until it's paid",
    async (gaveUp) => {
      const { email, subscription } = await subscribe();
      const [item] = subscription.items.data;
      const renewedAt = item.current_period_end;
      item.current_period_start = renewedAt;
      item.current_period_end = renewedAt + 30 * 24 * 60 * 60;
      subscription.status = "past_due";
      await announce("updated", subscription, seconds(5));
      const inNewPeriod = new Date((renewedAt + 60) * 1000);
      expect(await hasAccess(email, inNewPeriod)).toBe(false);

      subscription.status = gaveUp;
      // What Stripe sets when its retries end in cancelling.
      if (gaveUp === "canceled") {
        subscription.cancellation_details = { reason: "payment_failed" };
      }
      await announce(
        gaveUp === "canceled" ? "deleted" : "updated",
        subscription,
        seconds(10),
      );
      expect(await hasAccess(email, inNewPeriod)).toBe(false);

      subscription.status = "active";
      await announce("updated", subscription, seconds(15));
      // Stripe can collect on an unpaid subscription, never on a canceled one.
      expect(await hasAccess(email, inNewPeriod)).toBe(gaveUp === "unpaid");
    },
  );

  test("an older event never overwrites a newer one", async () => {
    const { email, subscription } = await subscribe();
    const stale = structuredClone(subscription);
    subscription.status = "canceled";
    await announce("deleted", subscription, seconds(60));
    await announce("updated", stale, seconds(30));
    expect(await statusOf(email)).toBe("canceled");
  });

  test("within one second, the event that comes first in life loses", async () => {
    const { email, subscription } = await subscribe();
    const second = seconds(60);
    const stale = { ...structuredClone(subscription), status: "incomplete" };
    await announce("updated", subscription, second);
    await announce("created", stale, second);
    expect(await hasAccess(email)).toBe(true);

    await announce(
      "deleted",
      { ...subscription, status: "canceled" },
      second + 1,
    );
    await announce("updated", subscription, second + 1);
    expect(await statusOf(email)).toBe("canceled");
  });

  test("cancelled at once, programming lasts to the end of the paid period", async () => {
    const { email, subscription } = await subscribe();
    const [item] = subscription.items.data;
    subscription.status = "canceled";
    subscription.cancellation_details = { reason: "cancellation_requested" };
    await announce("deleted", subscription, seconds(5));
    expect(await hasAccess(email)).toBe(true);
    const periodEnd = new Date(item.current_period_end * 1000);
    expect(await hasAccess(email, periodEnd)).toBe(false);
  });

  test("subscriptions this site didn't sell are acknowledged and ignored", async () => {
    const { subscription } = await subscribe();
    await announce("created", { ...subscription, id: "sub_x", metadata: {} });
    expect(await getDb().$count(subscriptions)).toBe(1);
  });
});

describe("the Billing Portal", () => {
  const open = () => openBillingPortal().catch((error: Error) => error.message);

  async function signIn(email: string) {
    const client = await clientByEmail(email);
    session.userId = client.userId;
  }

  test("opens for the signed-in client's own customer", async () => {
    const other = await subscribe();
    const mine = await subscribe();
    await signIn(mine.email);
    const url = String(await open());
    const billing = stripe.billingSessions.get(url.split("/").at(-1)!);
    expect(billing?.customer).toBe(mine.subscription.customer);
    expect(billing?.customer).not.toBe(other.subscription.customer);
    expect(billing?.return_url).toMatch(/\/portal$/);
  });

  test("refuses visitors, and clients who never subscribed", async () => {
    await subscribe();
    const before = stripe.billingSessions.size;
    expect(await open()).toBe("redirect:/login");
    session.userId = randomUUID();
    expect(await open()).toMatchObject({ error: expect.any(String) });
    expect(stripe.billingSessions.size).toBe(before);
  });
});
