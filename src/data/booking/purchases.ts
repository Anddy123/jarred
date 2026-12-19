import "server-only";
import type Stripe from "stripe";
import { schema, type Tx } from "@/db";
import type { Service } from "../types";
import type { CheckoutMetadata, Sale } from "./handlers";

// One-time payments: the shared half of every service paid for up front.

const DAY = 24 * 60 * 60 * 1000;

/** When sessions bought at `from` lapse; null for never. */
export function expiryOf(service: Service, from: Date): Date | null {
  return service.expiryDays > 0
    ? new Date(from.getTime() + service.expiryDays * DAY)
    : null;
}

export function oneTimePayment(
  service: Service,
  metadata: CheckoutMetadata,
): Pick<Stripe.Checkout.SessionCreateParams, "mode" | "line_items"> &
  Partial<Stripe.Checkout.SessionCreateParams> {
  return {
    mode: "payment",
    // Cards confirm at once. A delayed method would outlive the slot's hold.
    allowed_payment_method_types: ["card"],
    // Copied to the payment, so refund events can be traced to the booking.
    payment_intent_data: { metadata },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: service.priceCents,
          product_data: { name: service.name },
        },
      },
    ],
  };
}

/** Writes the purchase row: the sessions bought, when they lapse, what was paid. */
export async function recordPurchase(
  tx: Tx,
  { session, service, clientId, now }: Sale,
): Promise<{ purchaseId: string }> {
  const intent = session.payment_intent;
  const [row] = await tx
    .insert(schema.purchases)
    .values({
      clientId,
      serviceId: service.id,
      sessions: service.sessions,
      minutes: service.minutes,
      expiresAt: expiryOf(service, now),
      amountPaidCents: session.amount_total ?? 0,
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId: typeof intent === "string" ? intent : intent?.id,
      createdAt: now,
    })
    .returning({ id: schema.purchases.id });
  return { purchaseId: row.id };
}
