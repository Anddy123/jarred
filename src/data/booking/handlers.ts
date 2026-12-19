import "server-only";
import type Stripe from "stripe";
import type { Tx } from "@/db";
import type { Service, ServiceType } from "../types";
import { packCheckout } from "./pack";
import { singleCheckout } from "./single";
import { subscriptionCheckout } from "./subscription";
import type { SoldTerms } from "./sold-terms";
import type { AfterCommit } from "./webhook";

// How each service type is sold. To sell a new type, write its CheckoutHandler
// in its own file and register it here; a type with no handler can't be bought.

export type CheckoutMetadata = {
  booking_id: string;
  service_id: string;
} & SoldTerms;

/** A paid Checkout session, inside the webhook's transaction. */
export interface Sale {
  session: Stripe.Checkout.Session;
  /** As it was when checkout started, whatever the coach has edited since. */
  service: Service;
  clientId: string;
  now: Date;
}

export interface CheckoutHandler {
  /** What the customer is charged. Build it from `service`, which is fresh from the DB. */
  sessionParams(
    service: Service,
    metadata: CheckoutMetadata,
  ): Pick<Stripe.Checkout.SessionCreateParams, "mode" | "line_items"> &
    Partial<Stripe.Checkout.SessionCreateParams>;
  /**
   * Records what was bought. The returned purchase is attached to the booking;
   * null when the booking isn't paid from a purchase.
   */
  recordSale(
    tx: Tx,
    sale: Sale,
  ): Promise<{ purchaseId: string | null; afterCommit?: AfterCommit[] }>;
}

const handlers: Partial<Record<ServiceType, CheckoutHandler>> = {
  single: singleCheckout,
  sub: subscriptionCheckout,
  pack: packCheckout,
  group: packCheckout,
};

export function checkoutHandlerFor(
  type: ServiceType,
): CheckoutHandler | undefined {
  return handlers[type];
}
