import "server-only";
import { desc } from "drizzle-orm";
import { io } from "next/cache";
import type Stripe from "stripe";
import { getDb, schema } from "@/db";
import { getStripe } from "@/lib/stripe";
import type { PromoCode, PromoStatus } from "../types";
import { PROMO_ROW_KEY } from "./stripe";

type Row = typeof schema.promoCodes.$inferSelect;

function remoteStatus(promo: Stripe.PromotionCode): PromoStatus {
  if (promo.active) return "active";
  if (promo.expires_at !== null && promo.expires_at * 1000 <= Date.now()) {
    return "expired";
  }
  return promo.max_redemptions !== null &&
    promo.times_redeemed >= promo.max_redemptions
    ? "used-up"
    : "off";
}

function fromStripe(promo: Stripe.PromotionCode, id = promo.id): PromoCode {
  const { coupon } = promo.promotion;
  const discount = typeof coupon === "string" ? null : coupon;
  return {
    id,
    code: promo.code,
    percentOff: discount?.percent_off ?? null,
    amountOffCents: discount?.amount_off ?? null,
    maxRedemptions: promo.max_redemptions,
    expiresAt: promo.expires_at
      ? new Date(promo.expires_at * 1000).toISOString()
      : null,
    uses: promo.times_redeemed,
    status: remoteStatus(promo),
  };
}

/** A code Stripe told us nothing about. */
function fromRow(row: Row, stripeReachable: boolean): PromoCode {
  const status: Record<Row["status"], PromoStatus> = {
    creating: "unfinished",
    inactive: "off",
    // A code Stripe doesn't have can't work, whatever our row says.
    active: stripeReachable ? "off" : "unknown",
  };
  return {
    id: row.id,
    code: row.code,
    percentOff: row.percentOff,
    amountOffCents: row.amountOffCents,
    maxRedemptions: row.maxRedemptions,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    uses: stripeReachable ? 0 : null,
    status: status[row.status],
  };
}

async function readStripe(): Promise<Stripe.PromotionCode[] | null> {
  try {
    return await getStripe()
      .promotionCodes.list(
        { limit: 100, expand: ["data.promotion.coupon"] },
        { timeout: 5_000, maxNetworkRetries: 1 },
      )
      .autoPagingToArray({ limit: 1_000 });
  } catch (error) {
    console.error("[promos] could not read Stripe", error);
    return null;
  }
}

/**
 * Every code for the admin table, newest first. Whether a code works and how
 * often it was used come from Stripe, so this is never cached. Codes that work
 * but have no row here are listed too: the coach must see everything that can
 * discount a sale.
 */
export async function listPromoCodes(): Promise<{
  codes: PromoCode[];
  stripeReachable: boolean;
}> {
  // Keeps the Stripe call out of the build's prerendering.
  await io();
  const [rows, remote] = await Promise.all([
    getDb()
      .select()
      .from(schema.promoCodes)
      .orderBy(desc(schema.promoCodes.createdAt)),
    readStripe(),
  ]);
  const unmatched = new Set(remote ?? []);
  const codes = rows.map((row) => {
    const match = [...unmatched].find(
      (promo) =>
        promo.id === row.stripePromotionCodeId ||
        promo.metadata?.[PROMO_ROW_KEY] === row.id,
    );
    if (!match) return fromRow(row, remote !== null);
    unmatched.delete(match);
    return fromStripe(match, row.id);
  });
  const elsewhere = [...unmatched]
    .filter((promo) => promo.active)
    .map((promo) => fromStripe(promo));
  return { codes: [...elsewhere, ...codes], stripeReachable: remote !== null };
}
