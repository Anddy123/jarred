import "server-only";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { z } from "zod";
import { getDb, schema, type Tx } from "@/db";
import { rowToService } from "@/db/mappers";
import { upsertClientForContact } from "../clients";
import { expireDeadHolds, lockCalendar, slotIsOpen } from "./calendar";
import { checkoutHandlerFor } from "./handlers";
import { releaseHold } from "./holds";
import { sendBookingPaid } from "./notify";
import { applyEarlierRefund, applyFailedRefund, applyRefund } from "./refunds";
import { serviceAsSold } from "./sold-terms";
import { syncSubscription } from "./subscription";

// Applies Stripe events. Each event runs in one transaction and returns the work
// to do once it has committed (emails, portal access), which can fail without
// undoing the payment.

export type AfterCommit = () => Promise<void>;

type EventHandler<T extends Stripe.Event.Type> = (
  tx: Tx,
  event: Extract<Stripe.Event, { type: T }>,
  now: Date,
) => Promise<AfterCommit[]>;

const eventHandlers: {
  [T in Stripe.Event.Type]?: EventHandler<T>;
} = {
  "checkout.session.completed": (tx, event, now) =>
    applyPaidCheckout(tx, event.data.object, now),
  "checkout.session.async_payment_succeeded": (tx, event, now) =>
    applyPaidCheckout(tx, event.data.object, now),
  "checkout.session.async_payment_failed": (tx, event, now) =>
    applyAbandonedCheckout(tx, event.data.object, now),
  "checkout.session.expired": (tx, event, now) =>
    applyAbandonedCheckout(tx, event.data.object, now),
  "customer.subscription.created": syncSubscription,
  "customer.subscription.updated": syncSubscription,
  "customer.subscription.deleted": syncSubscription,
  "charge.refunded": applyRefund,
  "refund.failed": applyFailedRefund,
  "refund.updated": applyFailedRefund,
};

/** Safe to call again with the same event, and with events in any order. */
export async function processStripeEvent(
  event: Stripe.Event,
  now = new Date(),
): Promise<{ handled: boolean; afterCommit: AfterCommit[] }> {
  const handler = eventHandlers[event.type] as
    EventHandler<Stripe.Event.Type> | undefined;
  if (!handler) return { handled: false, afterCommit: [] };

  return getDb().transaction(async (tx) => {
    const fresh = await tx
      .insert(schema.stripeEvents)
      .values({ id: event.id, type: event.type })
      .onConflictDoNothing()
      .returning({ id: schema.stripeEvents.id });
    if (fresh.length === 0) return { handled: false, afterCommit: [] };
    return { handled: true, afterCommit: await handler(tx, event, now) };
  });
}

function bookingIdOf(session: Stripe.Checkout.Session): string | null {
  return z.uuid().safeParse(session.metadata?.booking_id).data ?? null;
}

async function applyPaidCheckout(
  tx: Tx,
  session: Stripe.Checkout.Session,
  now: Date,
): Promise<AfterCommit[]> {
  // A delayed payment method reports "completed" before the money arrives.
  if (session.payment_status === "unpaid") return [];

  const { bookings, services, purchases, subscriptions } = schema;
  const bookingId = bookingIdOf(session);
  if (!bookingId) return [];

  await lockCalendar(tx);

  // "completed" and "async_payment_succeeded" are different events for one sale.
  const [sold] = await tx
    .select({ id: purchases.id })
    .from(purchases)
    .where(eq(purchases.stripeCheckoutSessionId, session.id));
  const [subscribed] = await tx
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(eq(subscriptions.stripeCheckoutSessionId, session.id));
  if (sold || subscribed) return [];

  const [row] = await tx
    .select({ booking: bookings, service: services })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(eq(bookings.id, bookingId));
  if (!row) {
    console.error("[stripe] paid session has no booking", session.id);
    return [];
  }
  const { booking } = row;
  const service = {
    ...serviceAsSold(rowToService(row.service), session.metadata),
    // The hold was made for the length on sale when checkout started.
    minutes: minutesOf(booking),
  };
  const handler = checkoutHandlerFor(service.type);
  if (!handler) throw new Error(`No checkout handler for ${service.type}`);

  const client = await upsertClientForContact(tx, {
    email: booking.contactEmail,
    name: booking.contactName,
    phone: booking.contactPhone,
  });
  const { purchaseId, afterCommit = [] } = await handler.recordSale(tx, {
    session,
    service,
    clientId: client.id,
    now,
  });

  const slotKept = await keepSlot(tx, booking, now);
  await tx
    .update(bookings)
    .set({
      clientId: client.id,
      purchaseId,
      stripeCheckoutSessionId: session.id,
      ...(slotKept
        ? { status: "confirmed", holdExpiresAt: null, cancelledAt: null }
        : // The booking goes, the purchase stays: its credit is unspent.
          { status: "cancelled", cancelledAt: booking.cancelledAt ?? now }),
    })
    .where(eq(bookings.id, bookingId));

  if (purchaseId) {
    const refund = await applyEarlierRefund(tx, purchaseId, now);
    if (refund.revoked) return refund.afterCommit;
    afterCommit.push(...refund.afterCommit);
  }

  return [
    ...afterCommit,
    () =>
      sendBookingPaid({
        bookingId,
        slotKept,
        amountPaidCents: session.amount_total ?? 0,
      }),
  ];
}

const minutesOf = (booking: { startsAt: Date; endsAt: Date }) =>
  (booking.endsAt.getTime() - booking.startsAt.getTime()) / 60_000;

/** Whether a paid booking can have its slot. */
async function keepSlot(
  tx: Tx,
  booking: typeof schema.bookings.$inferSelect,
  now: Date,
): Promise<boolean> {
  const holdIsLive =
    booking.status === "pending" &&
    booking.holdExpiresAt !== null &&
    booking.holdExpiresAt > now;
  if (holdIsLive) return true;

  // The payment came in after the hold was released. Give the slot back if
  // nobody else has it, judging the notice period by when it was booked.
  await expireDeadHolds(tx, now);
  return slotIsOpen(tx, booking.startsAt, {
    now: booking.createdAt,
    minutes: minutesOf(booking),
    excludeBookingId: booking.id,
  });
}

async function applyAbandonedCheckout(
  tx: Tx,
  session: Stripe.Checkout.Session,
  now: Date,
): Promise<AfterCommit[]> {
  const bookingId = bookingIdOf(session);
  if (bookingId) {
    await lockCalendar(tx);
    await releaseHold(bookingId, now, tx);
  }
  return [];
}
