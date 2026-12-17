import "server-only";
import Stripe from "stripe";
import { stripeApiOverride } from "./stripe-config";

// The only place a Stripe client is made. Server only; the browser just follows
// the hosted Checkout URL.
let cached: { key: string; client: Stripe } | undefined;

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  if (cached?.key !== key) {
    cached = {
      key,
      client: new Stripe(key, {
        ...stripeApiOverride(process.env.STRIPE_API_BASE_URL, key),
        maxNetworkRetries: 2,
        timeout: 15_000,
      }),
    };
  }
  return cached.client;
}
