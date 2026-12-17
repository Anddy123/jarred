import "server-only";
import { z } from "zod";
import type { Service } from "../types";

// What a checkout is selling, written into its Stripe metadata when it starts.
// The coach may edit the service while the customer is paying; the webhook
// records these terms, not the edited ones.

export type SoldTerms = {
  sold_type: string;
  sold_sessions: string;
  sold_expiry_days: string;
};

const wholeNumber = z
  .string()
  .regex(/^\d{1,6}$/)
  .transform(Number);

const soldTermsSchema = z.object({
  sold_type: z.enum(["single", "pack", "group", "sub"]),
  sold_sessions: wholeNumber,
  sold_expiry_days: wholeNumber,
});

export function soldTerms(service: Service): SoldTerms {
  return {
    sold_type: service.type,
    sold_sessions: String(service.sessions),
    sold_expiry_days: String(service.expiryDays),
  };
}

/** The service as it was sold. Checkouts opened before terms were kept use it as it is. */
export function serviceAsSold(service: Service, metadata: unknown): Service {
  const { data } = soldTermsSchema.safeParse(metadata);
  if (!data) return service;
  return {
    ...service,
    type: data.sold_type,
    sessions: data.sold_sessions,
    expiryDays: data.sold_expiry_days,
  };
}
