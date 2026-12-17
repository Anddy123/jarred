"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { cancelBooking, type CancelResult } from "@/data/booking/cancel";
import { sendBookingCancelled } from "@/data/booking/notify-cancelled";
import { sendBookingRescheduled } from "@/data/booking/notify-rescheduled";
import {
  rescheduleBooking,
  type RescheduleResult,
} from "@/data/booking/reschedule";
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

const moveSchema = z.strictObject({
  bookingId: z.uuid(),
  startsAt: z.iso.datetime(),
});

const moveRefusals = {
  "not-found": "This session is no longer on the calendar.",
  started: "This session has already started, so it can't be moved.",
  // The coach isn't held to these two; listed so every reason has words.
  "too-late": "This session can't be moved any more.",
  "expires-first": "The client's sessions expire before that time.",
  "slot-taken": "That time was just taken. Pick another one.",
} as const;

export type MoveSessionResult = { ok: true } | { ok: false; error: string };

/** The coach may move any upcoming session to an open time, whatever the window. */
export async function moveSession(input: unknown): Promise<MoveSessionResult> {
  try {
    await requireOwner();
  } catch {
    return { ok: false, error: "You must be signed in as the coach." };
  }

  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Pick a time and try again." };
  }
  const { bookingId } = parsed.data;

  let result: RescheduleResult;
  try {
    result = await rescheduleBooking({
      bookingId,
      startsAt: new Date(parsed.data.startsAt),
    });
  } catch (error) {
    console.error("[admin] could not move", bookingId, error);
    return { ok: false, error: "Could not move the session. Try again." };
  }
  if (!result.ok) return { ok: false, error: moveRefusals[result.reason] };

  if (result.moved) {
    updateTag(CACHE_TAGS.availability);
    revalidatePath("/admin/bookings");
    const { from } = result;
    after(async () => {
      try {
        await sendBookingRescheduled(bookingId, from, "coach");
      } catch (error) {
        console.error("[admin] reschedule emails failed", error);
      }
    });
  }
  return { ok: true };
}
