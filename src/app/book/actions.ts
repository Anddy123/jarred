"use server";

import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import { startCheckout } from "@/data/booking/checkout";
import { findPendingHold, HOLD_MINUTES } from "@/data/booking/holds";
import { bookingInputSchema } from "@/data/booking/input";
import { CACHE_TAGS } from "@/data/cache-tags";
import { HOLD_COOKIE } from "./hold-cookie";

export type BookingActionResult =
  { ok: true; url: string } | { ok: false; slotTaken?: boolean; error: string };

/** Holds the chosen slot and returns the Stripe Checkout page to pay on. */
export async function startBooking(
  input: unknown,
): Promise<BookingActionResult> {
  const parsed = bookingInputSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues.find(({ path }) =>
      ["name", "email", "phone", "agreed"].includes(String(path[0])),
    );
    return {
      ok: false,
      error: issue?.message ?? "Check your details and try again.",
    };
  }

  const jar = await cookies();
  const ownHold = await findPendingHold(jar.get(HOLD_COOKIE)?.value);
  const result = await startCheckout(parsed.data, ownHold);
  updateTag(CACHE_TAGS.availability);
  if (!result.ok) return result;

  // Lets this browser change its mind without being blocked by its own hold.
  jar.set(HOLD_COOKIE, result.bookingId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/book",
    maxAge: HOLD_MINUTES * 60,
  });
  return { ok: true, url: result.url };
}
