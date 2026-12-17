"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { cancelBooking, type CancelResult } from "@/data/booking/cancel";
import { sendBookingCancelled } from "@/data/booking/notify-cancelled";
import { CACHE_TAGS } from "@/data/cache-tags";
import { getDb } from "@/db";
import { requireOwner } from "@/lib/auth/owner";

const cancelSchema = z.strictObject({
  bookingId: z.uuid(),
  returnCredit: z.boolean(),
});

export type CancelSessionResult =
  { ok: true; alreadyCancelled: boolean } | { ok: false; error: string };

const refusals = {
  "not-found": "This session no longer exists.",
  "unpaid-hold": "This time is held for someone who is still paying.",
  started: "This session has already started, so it can't be cancelled.",
} as const;

/** The coach may cancel any upcoming session, whatever the late-cancel window. */
export async function cancelSession(
  input: unknown,
): Promise<CancelSessionResult> {
  try {
    await requireOwner();
  } catch {
    return { ok: false, error: "You must be signed in as the coach." };
  }

  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Check the session and try again." };
  }
  const { bookingId, returnCredit } = parsed.data;

  let result: CancelResult;
  try {
    result = await getDb().transaction((tx) =>
      cancelBooking(tx, {
        bookingId,
        now: new Date(),
        creditConsumed: !returnCredit,
      }),
    );
  } catch (error) {
    console.error("[admin] could not cancel", bookingId, error);
    return { ok: false, error: "Could not cancel the session. Try again." };
  }
  if (!result.ok) return { ok: false, error: refusals[result.reason] };

  updateTag(CACHE_TAGS.availability);
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/clients");

  if (!result.alreadyCancelled) {
    after(async () => {
      try {
        await sendBookingCancelled(bookingId);
      } catch (error) {
        console.error("[booking] cancellation email not sent", error);
      }
    });
  }
  return { ok: true, alreadyCancelled: result.alreadyCancelled };
}
