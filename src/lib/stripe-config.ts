import { isLoopbackUrl } from "./loopback";

/**
 * STRIPE_API_BASE_URL points the SDK at the local stub in tests. It is refused
 * for anything but a test key and a loopback address, so it can never divert
 * real payments.
 */
export function stripeApiOverride(baseUrl: string | undefined, key: string) {
  if (!baseUrl) return {};
  if (!key.startsWith("sk_test_")) {
    throw new Error("STRIPE_API_BASE_URL only works with a Stripe test key");
  }
  if (!isLoopbackUrl(baseUrl)) {
    throw new Error("STRIPE_API_BASE_URL must be a loopback address");
  }
  const url = new URL(baseUrl);
  return {
    protocol:
      url.protocol === "https:" ? ("https" as const) : ("http" as const),
    host: url.hostname,
    port: url.port,
  };
}
