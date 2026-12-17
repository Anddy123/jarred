import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { rowToService } from "@/db/mappers";
import { siteUrl } from "@/lib/site-url";
import { getStripe } from "@/lib/stripe";
import { isBeforeExpiry } from "./balance-rules";
import { checkoutHandlerFor, type CheckoutMetadata } from "./handlers";
import { CHECKOUT_MINUTES, createHold, releaseHold } from "./holds";
import type { BookingInput } from "./input";
import { expiryOf } from "./purchases";
import { soldTerms } from "./sold-terms";

export type StartCheckoutResult =
  | { ok: true; url: string; bookingId: string }
  | { ok: false; slotTaken?: boolean; error: string };

const refused = (error: string, slotTaken = false): StartCheckoutResult => ({
  ok: false,
  slotTaken,
  error,
});

/**
 * A visitor who comes back from Stripe to change something would find their own
 * hold in the way. Expiring the Stripe session first means the old one can't be
 * paid afterwards; if it won't expire it was probably just paid, so it stays.
 */
async function releaseOwnHold(bookingId: string, now: Date): Promise<void> {
  const { bookings } = schema;
  const [hold] = await getDb()
    .select({ sessionId: bookings.stripeCheckoutSessionId })
    .from(bookings)
    .where(and(eq(bookings.id, bookingId), eq(bookings.status, "pending")));
  if (!hold) return;
  if (hold.sessionId) {
    try {
      await getStripe().checkout.sessions.expire(hold.sessionId);
    } catch {
      return;
    }
  }
  await releaseHold(bookingId, now);
}

/** Holds the slot and opens a hosted Stripe Checkout page for it. */
export async function startCheckout(
  input: BookingInput,
  ownHoldId?: string,
): Promise<StartCheckoutResult> {
  const db = getDb();
  const now = new Date();

  // Read here, not from the cache: this is the price that gets charged.
  const [row] = await db
    .select()
    .from(schema.services)
    .where(
      and(
        eq(schema.services.id, input.serviceId),
        eq(schema.services.live, true),
      ),
    );
  if (!row) return refused("That service is no longer available.");
  const service = rowToService(row);

  const handler = checkoutHandlerFor(service.type);
  if (!handler) {
    return refused(`${service.name} can't be booked online yet.`);
  }

  // Paying comes later than this, so a time that passes now is safe then too.
  if (!isBeforeExpiry(expiryOf(service, now), new Date(input.startsAt))) {
    return refused(
      `${service.name} has to be used within ${service.expiryDays} days. Pick an earlier time.`,
      true,
    );
  }

  if (ownHoldId) await releaseOwnHold(ownHoldId, now);

  const hold = await createHold(input, service, now);
  if (!hold.ok) {
    switch (hold.reason) {
      case "slot-taken":
        return refused("That time was just taken. Pick another one.", true);
      case "too-many-holds":
        return refused(
          "You already have bookings waiting for payment. Finish one of them, or try again in half an hour.",
        );
      case "cannot-subscribe":
        // Whoever typed the email hasn't proved it's theirs, so don't say why.
        return refused(
          `We can't start ${service.name} with this email right now. If you have a client login, sign in to your portal, or contact your coach.`,
        );
    }
  }

  const { bookingId } = hold;
  const metadata: CheckoutMetadata = {
    booking_id: bookingId,
    service_id: service.id,
    ...soldTerms(service),
  };
  try {
    const session = await getStripe().checkout.sessions.create(
      {
        ...handler.sessionParams(service, metadata),
        metadata,
        // Codes come from /admin/pricing. Stripe checks them and counts uses.
        allow_promotion_codes: true,
        client_reference_id: bookingId,
        customer_email: input.email,
        expires_at: Math.floor(now.getTime() / 1000) + CHECKOUT_MINUTES * 60,
        success_url: `${siteUrl()}/book/confirmation?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl()}/book`,
      },
      { idempotencyKey: `booking-${bookingId}` },
    );
    if (!session.url) throw new Error("Stripe returned no Checkout URL");
    await db
      .update(schema.bookings)
      .set({ stripeCheckoutSessionId: session.id })
      .where(eq(schema.bookings.id, bookingId));
    return { ok: true, url: session.url, bookingId };
  } catch (error) {
    console.error("[checkout] could not open Stripe Checkout", error);
    await releaseHold(bookingId, now);
    return refused("Could not open the payment page. Try again.");
  }
}
