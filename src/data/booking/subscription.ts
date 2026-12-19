import "server-only";
import { and, eq, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import type Stripe from "stripe";
import { z } from "zod";
import { schema, type Tx } from "@/db";
import { liveSubscriptionsFor } from "../subscriptions";
import { paidThroughOf } from "../subscription-access";
import type { CheckoutHandler } from "./handlers";
import { sendDoubleSubscriptionAlert } from "./payment-alerts";
import type { AfterCommit } from "./webhook";

// Online coaching: a monthly Stripe subscription. The slot booked with it is the
// one kickoff call, so there is no purchase and no credit.

const { bookings, subscriptions } = schema;

const idOf = (ref: string | { id: string }) =>
  typeof ref === "string" ? ref : ref.id;

export const subscriptionCheckout: CheckoutHandler = {
  sessionParams: (service, metadata) => ({
    mode: "subscription",
    allowed_payment_method_types: ["card"],
    // Copied to the subscription, whose events can arrive before the session's.
    subscription_data: { metadata },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: service.priceCents,
          recurring: { interval: "month" },
          product_data: { name: service.name },
        },
      },
    ],
  }),

  async recordSale(tx, { session, service, clientId }) {
    if (!session.subscription || !session.customer) {
      throw new Error(`Checkout session ${session.id} has no subscription`);
    }
    const stripeSubscriptionId = idOf(session.subscription);
    const sale = {
      clientId,
      stripeCheckoutSessionId: session.id,
      firstPaymentCents: session.amount_total ?? 0,
    };
    await tx
      .insert(subscriptions)
      .values({
        ...sale,
        serviceId: service.id,
        stripeSubscriptionId,
        stripeCustomerId: idOf(session.customer),
        // Paid, so active. The subscription's own event fills in the rest.
        status: "active",
      })
      // Its event got here first and knows the status better.
      .onConflictDoUpdate({
        target: subscriptions.stripeSubscriptionId,
        set: sale,
      });
    return {
      purchaseId: null,
      afterCommit: await reportDoubleSubscription(tx, clientId),
    };
  },
};

/**
 * Checkout refuses a second subscription up front. One can only slip through if
 * the first payment's webhook was late by longer than the hold. Which one to end
 * and refund is the coach's decision, so they are told.
 */
async function reportDoubleSubscription(
  tx: Tx,
  clientId: string,
): Promise<AfterCommit[]> {
  const [client] = await tx
    .select({ name: schema.clients.name, email: schema.clients.email })
    .from(schema.clients)
    .where(eq(schema.clients.id, clientId));
  const live = await liveSubscriptionsFor(tx, client.email);
  if (live.length < 2) return [];
  return [() => sendDoubleSubscriptionAlert({ client, subscriptionIds: live })];
}

/**
 * Whether this email may open a subscription checkout. Call it under
 * `lockCalendar`, after `expireDeadHolds`.
 */
export async function canSubscribe(tx: Tx, email: string): Promise<boolean> {
  if ((await liveSubscriptionsFor(tx, email)).length > 0) return false;
  const [open] = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .innerJoin(schema.services, eq(bookings.serviceId, schema.services.id))
    .where(
      and(
        eq(bookings.status, "pending"),
        eq(schema.services.type, "sub"),
        eq(sql`lower(${bookings.contactEmail})`, email.toLowerCase()),
      ),
    )
    .limit(1);
  return !open;
}

const toDate = (seconds: number) => new Date(seconds * 1000);

/** What we store of a Stripe subscription. Periods live on its items. */
function stateOf(subscription: Stripe.Subscription) {
  const [item] = subscription.items.data;
  if (!item) throw new Error(`Subscription ${subscription.id} has no items`);
  const { current_period_start: start, current_period_end: end } = item;
  const { status, cancel_at: cancelAt } = subscription;
  return {
    status,
    currentPeriodEnd: toDate(end),
    paidThrough: paidThroughOf({
      status,
      start: toDate(start),
      end: toDate(end),
      cancellationReason: subscription.cancellation_details?.reason ?? null,
    }),
    // The Billing Portal may set a date instead of the flag.
    cancelAtPeriodEnd:
      subscription.cancel_at_period_end ||
      (cancelAt !== null && cancelAt <= end),
  };
}

// Stripe never revives these.
const FINAL_STATUSES = ["canceled", "incomplete_expired"];

/**
 * Mirrors customer.subscription.created/updated/deleted. The events arrive in
 * any order, and possibly before we know the client; recordSale links it later.
 */
export async function syncSubscription(
  tx: Tx,
  event:
    | Stripe.CustomerSubscriptionCreatedEvent
    | Stripe.CustomerSubscriptionUpdatedEvent
    | Stripe.CustomerSubscriptionDeletedEvent,
): Promise<AfterCommit[]> {
  const subscription = event.data.object;
  const { booking_id: ref } = subscription.metadata;
  const bookingId = z.uuid().safeParse(ref).data;
  if (!bookingId) return []; // Not sold by this site.
  const [booking] = await tx
    .select({ serviceId: bookings.serviceId })
    .from(bookings)
    .where(eq(bookings.id, bookingId));
  if (!booking) {
    console.error("[stripe] subscription has no booking", subscription.id);
    return [];
  }

  const eventAt = toDate(event.created);
  const state = { ...stateOf(subscription), lastEventAt: eventAt };
  // Event times are whole seconds. In a tie, "created" and "incomplete" can only
  // be the beginning of the story, so they lose to what is already stored.
  const winsTie =
    event.type !== "customer.subscription.created" &&
    state.status !== "incomplete";
  await tx
    .insert(subscriptions)
    .values({
      ...state,
      serviceId: booking.serviceId,
      stripeSubscriptionId: subscription.id,
      stripeCustomerId: idOf(subscription.customer),
    })
    .onConflictDoUpdate({
      target: subscriptions.stripeSubscriptionId,
      set: state,
      setWhere: and(
        notInArray(subscriptions.status, FINAL_STATUSES),
        or(
          isNull(subscriptions.lastEventAt),
          lt(subscriptions.lastEventAt, eventAt),
          winsTie ? eq(subscriptions.lastEventAt, eventAt) : undefined,
        ),
      ),
    });
  return [];
}
