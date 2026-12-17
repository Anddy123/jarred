import { revalidateTag } from "next/cache";
import { after } from "next/server";
import type Stripe from "stripe";
import { processStripeEvent } from "@/data/booking/webhook";
import { CACHE_TAGS } from "@/data/cache-tags";
import { getStripe } from "@/lib/stripe";

// The source of truth for payments. Stripe retries anything but a 2xx, so a 500
// here is safe: processing is one transaction and idempotent.
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not set");

  // The signature covers the exact bytes, so read the body as text.
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      body,
      request.headers.get("stripe-signature") ?? "",
      secret,
    );
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const { handled, afterCommit } = await processStripeEvent(event);
  if (handled) revalidateTag(CACHE_TAGS.availability, { expire: 0 });

  for (const task of afterCommit) {
    after(async () => {
      try {
        await task();
      } catch (error) {
        console.error("[stripe] follow-up failed for", event.id, error);
      }
    });
  }
  return new Response(null, { status: 200 });
}
