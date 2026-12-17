"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { NO_CREDIT } from "@/data/booking/credit-rules";
import { sendSessionBooked } from "@/data/booking/notify";
import {
  bookWithCredit,
  type SpendCreditResult,
} from "@/data/booking/portal-booking";
import { getClientSession, type ClientSession } from "@/data/booking/sessions";
import { CACHE_TAGS } from "@/data/cache-tags";
import { getClientByUserId } from "@/data/clients";
import { requireClient } from "@/lib/auth/session";

// The time is all the browser gets to say. Who is booking comes from the
// session, and what is spent comes from their own purchases.
const inputSchema = z.strictObject({ startsAt: z.iso.datetime() });

export type BookSessionResult =
  { ok: true; booking: ClientSession } | { ok: false; error: string };

type Refusal = Extract<SpendCreditResult, { ok: false }>["reason"];

const REFUSALS: Record<Refusal, string> = {
  "no-sessions": NO_CREDIT["no-sessions"].text,
  expired: NO_CREDIT.expired.text,
  "expires-first":
    "Your sessions expire before that time. Pick an earlier one, or buy more.",
  "slot-taken": "That time was just taken. Pick another one.",
};

/** Books one of the signed-in client's remaining sessions. Nothing is charged. */
export async function bookSession(input: unknown): Promise<BookSessionResult> {
  const user = await requireClient();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Pick a time and try again." };
  }

  const client = await getClientByUserId(user.id);
  if (!client) return { ok: false, error: REFUSALS["no-sessions"] };

  const result = await bookWithCredit(client, new Date(parsed.data.startsAt));
  if (!result.ok) return { ok: false, error: REFUSALS[result.reason] };
  const { bookingId } = result;

  updateTag(CACHE_TAGS.availability);
  after(async () => {
    try {
      await sendSessionBooked(bookingId);
    } catch (error) {
      console.error("[portal] booking emails failed", error);
    }
  });

  const booking = await getClientSession(client.id, bookingId);
  if (!booking) throw new Error(`Booking ${bookingId} not found`);
  return { ok: true, booking };
}
