import "server-only";
import { and, eq, ne } from "drizzle-orm";
import Stripe from "stripe";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getStripe } from "@/lib/stripe";
import type { PromoInput } from "./input";
import {
  findPromotionCode,
  PROMO_ROW_KEY,
  switchOffPromotionCode,
} from "./stripe";

// A code lives in two places, and either write can fail. The row goes in first as
// `creating`, so an interrupted attempt is always visible in admin and can be
// switched off there.

const { promoCodes } = schema;

export type PromoResult = { ok: true } | { ok: false; error: string };
const failed = (error: string): PromoResult => ({ ok: false, error });

const IN_USE = "That code is already in use. Switch it off or pick another.";

/** How long an unfinished row may belong to a request that is still running. */
const CREATE_TIMEOUT_MS = 2 * 60_000;

async function reserve(input: PromoInput): Promise<string | null> {
  const [row] = await getDb()
    .insert(promoCodes)
    .values({ ...input, status: "creating" })
    .onConflictDoNothing()
    .returning({ id: promoCodes.id });
  return row?.id ?? null;
}

/**
 * Stripe lets a code be reused once the old one has expired or been used up, but
 * the old row still holds the name. Frees it if Stripe says the code is dead.
 */
async function freeDeadCode(code: string): Promise<void> {
  const [row] = await getDb()
    .select()
    .from(promoCodes)
    .where(and(eq(promoCodes.code, code), ne(promoCodes.status, "inactive")));
  if (!row) return;
  const age = Date.now() - row.createdAt.getTime();
  if (row.status === "creating" && age < CREATE_TIMEOUT_MS) return;
  if ((await findPromotionCode(row))?.active) return;
  await getDb()
    .update(promoCodes)
    .set({ status: "inactive" })
    .where(eq(promoCodes.id, row.id));
}

/** Makes sure a failed attempt left nothing working. False if it can't tell. */
async function undo(
  id: string,
  code: string,
  couponId: string | undefined,
): Promise<boolean> {
  try {
    const promo = await findPromotionCode({
      id,
      code,
      stripePromotionCodeId: null,
    });
    if (promo) await switchOffPromotionCode(promo.id);
    if (couponId) await getStripe().coupons.del(couponId);
    await getDb()
      .delete(promoCodes)
      .where(and(eq(promoCodes.id, id), eq(promoCodes.status, "creating")));
    return true;
  } catch (error) {
    console.error("[promos] could not undo a failed code", code, error);
    return false;
  }
}

/** Creates the coupon and promotion code in Stripe, and our record of them. */
export async function createPromoCode(input: PromoInput): Promise<PromoResult> {
  const { code, percentOff, amountOffCents, maxRedemptions, expiresAt } = input;

  let id: string | null;
  try {
    id = await reserve(input);
    if (!id) {
      await freeDeadCode(code);
      id = await reserve(input);
    }
  } catch (error) {
    console.error("[promos] could not reserve a code", error);
    return failed("Could not create the code. Try again.");
  }
  if (!id) return failed(IN_USE);

  let couponId: string | undefined;
  try {
    const stripe = getStripe();
    const coupon = await stripe.coupons.create(
      {
        // What the customer sees next to the discount.
        name: code,
        duration: "once",
        ...(percentOff !== null
          ? { percent_off: percentOff }
          : { amount_off: amountOffCents!, currency: "usd" }),
      },
      { idempotencyKey: `promo-coupon-${id}` },
    );
    couponId = coupon.id;
    const promo = await stripe.promotionCodes.create(
      {
        promotion: { type: "coupon", coupon: coupon.id },
        code,
        metadata: { [PROMO_ROW_KEY]: id },
        ...(maxRedemptions !== null && { max_redemptions: maxRedemptions }),
        ...(expiresAt && {
          expires_at: Math.floor(expiresAt.getTime() / 1000),
        }),
      },
      { idempotencyKey: `promo-code-${id}` },
    );
    const saved = await getDb()
      .update(promoCodes)
      .set({ status: "active", stripePromotionCodeId: promo.id })
      .where(and(eq(promoCodes.id, id), eq(promoCodes.status, "creating")))
      .returning({ id: promoCodes.id });
    if (saved.length === 0) throw new Error("Switched off while being created");
    return { ok: true };
  } catch (error) {
    console.error("[promos] could not create a code", error);
    if (!(await undo(id, code, couponId))) {
      return failed(
        `Something went wrong and ${code} may be half made. Switch it off in the table below, then try again.`,
      );
    }
    if (error instanceof Stripe.errors.StripeInvalidRequestError) {
      return failed(
        /already exists/i.test(error.message)
          ? IN_USE
          : "Stripe didn't accept that code. Check the details.",
      );
    }
    return failed("The code was not created. Try again.");
  }
}

/** Stops a code working, in Stripe first because that is what checkout asks. */
export async function deactivatePromoCode(id: string): Promise<PromoResult> {
  const db = getDb();
  const isRowId = z.uuid().safeParse(id).success;
  let rowId: string | undefined;
  let stripeId: string | undefined;
  try {
    const [row] = await db
      .select()
      .from(promoCodes)
      .where(
        eq(isRowId ? promoCodes.id : promoCodes.stripePromotionCodeId, id),
      );
    if (isRowId && !row) {
      return failed("That code no longer exists. Reload the page.");
    }
    rowId = row?.id;
    stripeId = row
      ? (row.stripePromotionCodeId ?? (await findPromotionCode(row))?.id)
      : id;
    if (stripeId) await switchOffPromotionCode(stripeId);
  } catch (error) {
    console.error("[promos] could not switch off", id, error);
    return failed("Could not switch the code off. It may still work.");
  }

  if (rowId) {
    try {
      await db
        .update(promoCodes)
        .set({ status: "inactive", stripePromotionCodeId: stripeId })
        .where(eq(promoCodes.id, rowId));
    } catch (error) {
      // The code is off, and admin reads that from Stripe, not from this row.
      console.error("[promos] switched off, but not recorded", id, error);
    }
  }
  return { ok: true };
}
