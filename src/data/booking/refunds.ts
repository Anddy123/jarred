import "server-only";
import { and, asc, eq, gt, lt, ne, or, sql, type SQL } from "drizzle-orm";
import type Stripe from "stripe";
import { schema, type Tx } from "@/db";
import { lockCalendar } from "./calendar";
import {
  sendPartialRefundAlert,
  sendPurchaseRefunded,
  sendRefundFailedAlert,
  sendSubscriptionRefundAlert,
  type RefundedSale,
} from "./payment-alerts";
import type { AfterCommit } from "./webhook";

// Refunds are made in Stripe. A full one takes the purchase back: its balance
// drops to 0 and its upcoming sessions are cancelled. A partial one changes
// nothing here, because only the coach knows what it was for.
//
// Two kinds of event are used. `charge.refunded` carries the total refunded so
// far, so several partial refunds add up without our counting. Refunds that fail
// or are cancelled later come as events about the refund itself.

const { bookings, clients, paymentRefunds, purchases, services } = schema;

const idOf = (ref: string | { id: string } | null) =>
  typeof ref === "string" ? ref : (ref?.id ?? null);

/**
 * Remembers a payment's refund state, since the sale itself may not be recorded
 * yet. False when a newer event has already been applied.
 */
async function rememberRefund(
  tx: Tx,
  paymentIntentId: string,
  state: {
    fullyRefunded: boolean;
    amountRefundedCents: number;
    lastEventAt: Date;
  },
  {
    onUpdate = state.amountRefundedCents,
    winsTie,
  }: {
    /** The total once there is one to change. */
    onUpdate?: number | SQL;
    /** Event times are whole seconds, so two can be equal. */
    winsTie: boolean;
  },
): Promise<boolean> {
  const applied = await tx
    .insert(paymentRefunds)
    .values({ stripePaymentIntentId: paymentIntentId, ...state })
    .onConflictDoUpdate({
      target: paymentRefunds.stripePaymentIntentId,
      set: { ...state, amountRefundedCents: onUpdate },
      setWhere: or(
        lt(paymentRefunds.lastEventAt, state.lastEventAt),
        winsTie ? eq(paymentRefunds.lastEventAt, state.lastEventAt) : undefined,
      ),
    })
    .returning({ id: paymentRefunds.stripePaymentIntentId });
  return applied.length > 0;
}

const saleColumns = {
  purchaseId: purchases.id,
  serviceName: services.name,
  clientName: clients.name,
  clientEmail: clients.email,
};

async function findPurchase(
  tx: Tx,
  paymentIntentId: string,
): Promise<(RefundedSale & { purchaseId: string }) | undefined> {
  const [sale] = await tx
    .select(saleColumns)
    .from(purchases)
    .innerJoin(services, eq(purchases.serviceId, services.id))
    .innerJoin(clients, eq(purchases.clientId, clients.id))
    .where(eq(purchases.stripePaymentIntentId, paymentIntentId));
  return sale;
}

/**
 * Invoices make their own payments, so a subscription's is found by customer.
 * Checkout makes a new Stripe customer for each subscription.
 */
async function findSubscription(
  tx: Tx,
  customerId: string | null,
): Promise<RefundedSale | undefined> {
  if (!customerId) return undefined;
  const { subscriptions } = schema;
  const [sale] = await tx
    .select({
      serviceName: services.name,
      clientName: clients.name,
      clientEmail: clients.email,
    })
    .from(subscriptions)
    .innerJoin(services, eq(subscriptions.serviceId, services.id))
    .innerJoin(clients, eq(subscriptions.clientId, clients.id))
    .where(eq(subscriptions.stripeCustomerId, customerId));
  return sale;
}

/** Cancels what hasn't started yet. Call after `lockCalendar`. */
async function revokePurchase(
  tx: Tx,
  sale: RefundedSale & { purchaseId: string },
  amountCents: number,
  now: Date,
): Promise<AfterCommit[]> {
  const { purchaseId } = sale;
  const revoked = await tx
    .update(purchases)
    .set({ status: "refunded" })
    .where(and(eq(purchases.id, purchaseId), eq(purchases.status, "active")))
    .returning({ id: purchases.id });
  if (revoked.length === 0) return [];

  const upcoming = and(
    eq(bookings.purchaseId, purchaseId),
    ne(bookings.status, "cancelled"),
    gt(bookings.startsAt, now),
  );
  const sessions = await tx
    .select({ startsAt: bookings.startsAt })
    .from(bookings)
    .where(upcoming)
    .orderBy(asc(bookings.startsAt));
  await tx
    .update(bookings)
    .set({ status: "cancelled", cancelledAt: now, holdExpiresAt: null })
    .where(upcoming);

  const cancelled = sessions.map(({ startsAt }) => startsAt);
  return [
    () =>
      sendPurchaseRefunded({
        sale,
        amountCents,
        cancelled,
        // A refund can fail and be made again, so the purchase isn't enough.
        key: `${purchaseId}-${now.getTime()}`,
      }),
  ];
}

/** charge.refunded: some or all of a payment went back. */
export async function applyRefund(
  tx: Tx,
  event: Stripe.ChargeRefundedEvent,
  now: Date,
): Promise<AfterCommit[]> {
  const charge = event.data.object;
  const paymentIntentId = idOf(charge.payment_intent);
  if (!paymentIntentId) return [];

  await lockCalendar(tx);
  const amountCents = charge.amount_refunded;
  const isNews = await rememberRefund(
    tx,
    paymentIntentId,
    {
      fullyRefunded: charge.refunded,
      amountRefundedCents: amountCents,
      lastEventAt: new Date(event.created * 1000),
    },
    { winsTie: charge.refunded },
  );
  if (!isNews) return [];

  const sale = await findPurchase(tx, paymentIntentId);
  if (sale) {
    if (charge.refunded) return revokePurchase(tx, sale, amountCents, now);
    return [() => sendPartialRefundAlert({ sale, amountCents, key: event.id })];
  }

  const subscribed = await findSubscription(tx, idOf(charge.customer));
  if (subscribed) {
    // One month's refund may be goodwill, and cancelling the subscription is
    // what ends access (at the end of the paid period), so that stays the
    // coach's call.
    return [
      () =>
        sendSubscriptionRefundAlert({
          sale: subscribed,
          amountCents,
          key: event.id,
        }),
    ];
  }
  // Either its sale is still on the way, or this site didn't make it.
  console.warn("[stripe] refund of a payment with no sale", paymentIntentId);
  return [];
}

/**
 * refund.failed, and refund.updated for one cancelled in time: the money stayed
 * with the coach, so the client gets their sessions back. Their old times may be
 * taken by now, so cancelled bookings stay cancelled.
 */
export async function applyFailedRefund(
  tx: Tx,
  event: Stripe.RefundFailedEvent | Stripe.RefundUpdatedEvent,
): Promise<AfterCommit[]> {
  const refund = event.data.object;
  // A failure also sends refund.updated, but refund.failed covers it.
  if (event.type === "refund.updated" && refund.status !== "canceled") {
    return [];
  }
  const paymentIntentId = idOf(refund.payment_intent);
  if (!paymentIntentId) return [];

  await lockCalendar(tx);
  const isNews = await rememberRefund(
    tx,
    paymentIntentId,
    {
      fullyRefunded: false,
      amountRefundedCents: 0,
      lastEventAt: new Date(event.created * 1000),
    },
    {
      // Earlier partial refunds may have gone through.
      onUpdate: sql`greatest(${paymentRefunds.amountRefundedCents} - ${refund.amount}, 0)`,
      winsTie: true,
    },
  );

  const purchase = await findPurchase(tx, paymentIntentId);
  const sale = purchase ?? (await findSubscription(tx, idOf(refund.customer)));
  if (!sale) {
    console.warn("[stripe] failed refund with no sale", paymentIntentId);
    return [];
  }
  const restored =
    isNews && purchase
      ? await tx
          .update(purchases)
          .set({ status: "active" })
          .where(
            and(
              eq(purchases.id, purchase.purchaseId),
              eq(purchases.status, "refunded"),
            ),
          )
          .returning({ id: purchases.id })
      : [];
  return [
    () =>
      sendRefundFailedAlert({
        sale,
        amountCents: refund.amount,
        restored: restored.length > 0,
        key: refund.id,
      }),
  ];
}

/**
 * Applies a refund that was reported before its sale. Call it once the sale is
 * recorded, under `lockCalendar`. When `revoked`, the sale is already undone, so
 * don't announce it.
 */
export async function applyEarlierRefund(
  tx: Tx,
  purchaseId: string,
  now: Date,
): Promise<{ revoked: boolean; afterCommit: AfterCommit[] }> {
  const [refund] = await tx
    .select({
      paymentIntentId: paymentRefunds.stripePaymentIntentId,
      full: paymentRefunds.fullyRefunded,
      amountCents: paymentRefunds.amountRefundedCents,
    })
    .from(paymentRefunds)
    .innerJoin(
      purchases,
      eq(purchases.stripePaymentIntentId, paymentRefunds.stripePaymentIntentId),
    )
    .where(eq(purchases.id, purchaseId));
  const sale = refund && (await findPurchase(tx, refund.paymentIntentId));
  if (!sale || refund.amountCents === 0) {
    return { revoked: false, afterCommit: [] };
  }

  const { amountCents } = refund;
  if (refund.full) {
    return {
      revoked: true,
      afterCommit: await revokePurchase(tx, sale, amountCents, now),
    };
  }
  return {
    revoked: false,
    afterCommit: [
      () => sendPartialRefundAlert({ sale, amountCents, key: purchaseId }),
    ],
  };
}
