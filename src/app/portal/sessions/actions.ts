"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { CancelOutcome } from "@/data/booking/cancel-window";
import { cancelOwnBooking } from "@/data/booking/client-cancel";
import { sendBookingCancelled } from "@/data/booking/notify-cancelled";
import { sendBookingRescheduled } from "@/data/booking/notify-rescheduled";
import {
  rescheduleBooking,
  type RescheduleResult,
} from "@/data/booking/reschedule";
import { CACHE_TAGS } from "@/data/cache-tags";
import { getClientByUserId } from "@/data/clients";
import { requireClient } from "@/lib/auth/session";

// Who is acting comes from the session. The booking id comes from the browser,
// so every write is also scoped to the signed-in client's own rows.

const cancelSchema = z.strictObject({ bookingId: z.uuid() });
const rescheduleSchema = z.strictObject({
  bookingId: z.uuid(),
  startsAt: z.iso.datetime(),
});

const NOT_FOUND = "This session isn't on your calendar any more.";

export type CancelMySessionResult =
  | { ok: true; outcome: CancelOutcome; alreadyCancelled: boolean }
  | { ok: false; error: string };

/** Cancels one of the signed-in client's sessions under the late-cancel rule. */
export async function cancelMySession(
  input: unknown,
): Promise<CancelMySessionResult> {
  const user = await requireClient();
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "Check the session and try again." };
  const client = await getClientByUserId(user.id);
  if (!client) return { ok: false, error: NOT_FOUND };

  const { bookingId } = parsed.data;
  const result = await cancelOwnBooking(client.id, bookingId);
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.reason === "started"
          ? "This session has already started, so it can't be cancelled."
          : NOT_FOUND,
    };
  }

  if (!result.alreadyCancelled) {
    updateTag(CACHE_TAGS.availability);
    after(async () => {
      try {
        await sendBookingCancelled(bookingId, new Date(), "client");
      } catch (error) {
        console.error("[portal] cancellation email not sent", error);
      }
    });
  }
  return {
    ok: true,
    outcome: result.outcome,
    alreadyCancelled: result.alreadyCancelled,
  };
}

type Refusal = Extract<RescheduleResult, { ok: false }>["reason"];

const RESCHEDULE_REFUSALS: Record<Refusal, string> = {
  "not-found": NOT_FOUND,
  started: "This session has already started, so it can't be moved.",
  "too-late":
    "It's inside the late-cancel window now, so this session can't be moved.",
  "expires-first":
    "Your sessions expire before that time. Pick an earlier one.",
  "slot-taken": "That time was just taken. Pick another one.",
};

export type RescheduleMySessionResult =
  { ok: true } | { ok: false; error: string };

/** Moves one of the signed-in client's sessions to another open time. */
export async function rescheduleMySession(
  input: unknown,
): Promise<RescheduleMySessionResult> {
  const user = await requireClient();
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "Pick a time and try again." };
  const client = await getClientByUserId(user.id);
  if (!client) return { ok: false, error: NOT_FOUND };

  const { bookingId } = parsed.data;
  const result = await rescheduleBooking({
    bookingId,
    startsAt: new Date(parsed.data.startsAt),
    clientId: client.id,
  });
  if (!result.ok)
    return { ok: false, error: RESCHEDULE_REFUSALS[result.reason] };

  if (result.moved) {
    updateTag(CACHE_TAGS.availability);
    const { from } = result;
    after(async () => {
      try {
        await sendBookingRescheduled(bookingId, from, "client");
      } catch (error) {
        console.error("[portal] reschedule emails failed", error);
      }
    });
  }
  return { ok: true };
}
