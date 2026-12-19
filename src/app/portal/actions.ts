"use server";

import { redirect } from "next/navigation";
import { clientForSessionUser } from "@/data/clients";
import { getClientSubscription } from "@/data/subscriptions";
import { requireClient } from "@/lib/auth/session";
import { siteUrl } from "@/lib/site-url";
import { getStripe } from "@/lib/stripe";

export interface BillingPortalState {
  error: string | null;
}

/**
 * Sends the signed-in client to Stripe's Billing Portal for their own customer.
 * Takes no input: nothing from the browser can choose whose billing opens.
 */
export async function openBillingPortal(): Promise<BillingPortalState> {
  const user = await requireClient();
  const client = await clientForSessionUser(user);
  const subscription = client && (await getClientSubscription(client.id));
  if (!subscription) {
    return { error: "There is no subscription on this account." };
  }

  let url: string;
  try {
    const session = await getStripe().billingPortal.sessions.create({
      customer: subscription.stripeCustomerId,
      return_url: `${siteUrl()}/portal`,
    });
    url = session.url;
  } catch (error) {
    console.error("[portal] could not open the Billing Portal", error);
    return { error: "Could not open billing. Try again." };
  }
  redirect(url);
}
