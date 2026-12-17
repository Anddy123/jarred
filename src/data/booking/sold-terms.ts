import type Stripe from "stripe";
import { z } from "zod";
import type { Service } from "../types";

// The coach can edit a service while somebody is on Stripe's page paying for it.
// What they were offered travels with the Checkout session, so they get that and
// not the edited version. (The price is already fixed in the session.)

const soldTermsSchema = z.object({
  sold_type: z.enum(["single", "pack", "group", "sub"]),
  sold_sessions: z.coerce.number().int().min(0),
  sold_expiry_days: z.coerce.number().int().min(0),
});

export function soldTerms(service: Service) {
  return {
    sold_type: service.type,
    sold_sessions: String(service.sessions),
    sold_expiry_days: String(service.expiryDays),
  };
}

/** The service as it was when the session was opened. */
export function withSoldTerms(
  service: Service,
  session: Stripe.Checkout.Session,
): Service {
  const terms = soldTermsSchema.safeParse(session.metadata).data;
  if (!terms) return service;
  return {
    ...service,
    type: terms.sold_type,
    sessions: terms.sold_sessions,
    expiryDays: terms.sold_expiry_days,
  };
}
