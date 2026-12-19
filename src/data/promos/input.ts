import { TZDate } from "@date-fns/tz";
import { z } from "zod";
import { TIME_ZONE } from "../time-zone";

export const PROMO_LIMITS = {
  code: 30,
  amountOffCents: 10_000_000,
  maxRedemptions: 100_000,
  years: 5,
} as const;

/** The last second of a yyyy-MM-dd day in Phoenix. */
function endOfDay(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const nextDay = new TZDate(year, month - 1, day + 1, TIME_ZONE);
  return new Date(nextDay.getTime() - 1000);
}

/** What the coach may create. `now` decides which expiry dates are in the past. */
export const promoInputSchema = (now: Date) =>
  z
    .strictObject({
      code: z
        .string()
        .trim()
        .toUpperCase()
        .min(3, "Use at least 3 characters for the code.")
        .max(
          PROMO_LIMITS.code,
          `Keep the code under ${PROMO_LIMITS.code} characters.`,
        )
        .regex(
          /^[A-Z0-9-]+$/,
          "Use only letters, numbers and dashes in the code.",
        ),
      percentOff: z
        .int("Use a whole number for the percentage.")
        .min(1, "Take off at least 1%.")
        .max(100, "A code can't take off more than 100%.")
        .nullable(),
      amountOffCents: z
        .int("Use whole cents for the amount.")
        .min(50, "Take off at least $0.50.")
        .max(PROMO_LIMITS.amountOffCents, "That amount is too large.")
        .nullable(),
      maxRedemptions: z
        .int("Use a whole number for the maximum uses.")
        .min(1, "Allow at least 1 use, or leave it empty for no limit.")
        .max(PROMO_LIMITS.maxRedemptions, "That is too many uses.")
        .nullable(),
      expiresOn: z.iso.date("Enter a valid expiry date.").nullable(),
    })
    .superRefine((promo, context) => {
      const refuse = (path: string, message: string) =>
        context.addIssue({ code: "custom", path: [path], message });

      if ((promo.percentOff === null) === (promo.amountOffCents === null)) {
        refuse("percentOff", "Enter either a percentage or an amount off.");
      }
      if (promo.expiresOn) {
        const expiresAt = endOfDay(promo.expiresOn);
        const latest = new Date(now);
        latest.setUTCFullYear(latest.getUTCFullYear() + PROMO_LIMITS.years);
        if (expiresAt <= now) {
          refuse("expiresOn", "Pick an expiry date that hasn't passed.");
        } else if (expiresAt >= latest) {
          refuse("expiresOn", "Pick an expiry date within 5 years.");
        }
      }
    })
    .transform(({ expiresOn, ...promo }) => ({
      ...promo,
      expiresAt: expiresOn ? endOfDay(expiresOn) : null,
    }));

export type PromoInput = z.infer<ReturnType<typeof promoInputSchema>>;

/** Our row id, or a Stripe id for a code made in the Stripe dashboard. */
export const promoIdSchema = z.union([
  z.uuid(),
  z
    .string()
    .max(255)
    .regex(/^promo_[A-Za-z0-9]+$/),
]);
