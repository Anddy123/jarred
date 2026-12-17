import "server-only";
import Stripe from "stripe";
import { getStripe } from "@/lib/stripe";

// The promotion-code calls shared by creating and switching off.

/** Metadata on a Stripe promotion code naming our row. */
export const PROMO_ROW_KEY = "promo_code_id";

export interface PromoRef {
  id: string;
  code: string;
  stripePromotionCodeId: string | null;
}

const isMissing = (error: unknown) =>
  error instanceof Stripe.errors.StripeInvalidRequestError &&
  error.code === "resource_missing";

/** The Stripe side of a row, found by metadata if its id was never saved. */
export async function findPromotionCode(
  row: PromoRef,
): Promise<Stripe.PromotionCode | null> {
  const { promotionCodes } = getStripe();
  if (row.stripePromotionCodeId) {
    try {
      return await promotionCodes.retrieve(row.stripePromotionCodeId);
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }
  const { data } = await promotionCodes.list({ code: row.code, limit: 100 });
  return (
    data.find((promo) => promo.metadata?.[PROMO_ROW_KEY] === row.id) ?? null
  );
}

/** Stops a code working. One Stripe doesn't have already doesn't work. */
export async function switchOffPromotionCode(id: string): Promise<void> {
  try {
    await getStripe().promotionCodes.update(id, { active: false });
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}
