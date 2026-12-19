import "server-only";
import { eq } from "drizzle-orm";
import { schema, type Tx } from "@/db";
import { lockCalendar } from "./calendar";

export interface CancelOptions {
  bookingId: string;
  now: Date;
  /** True uses up the session it was booked with; false gives it back. */
  creditConsumed: boolean;
}

export type CancelResult =
  | {
      ok: true;
      /** It was cancelled before this call, so nothing changed: send no email. */
      alreadyCancelled: boolean;
      /** What was recorded, which an earlier cancellation may have decided. */
      creditConsumed: boolean;
    }
  | { ok: false; reason: "not-found" | "unpaid-hold" | "started" };

/**
 * Cancels a confirmed booking, freeing its slot. The caller decides who may
 * cancel and what happens to the credit. Email the client after the commit.
 */
export async function cancelBooking(
  tx: Tx,
  { bookingId, now, creditConsumed }: CancelOptions,
): Promise<CancelResult> {
  const { bookings } = schema;
  await lockCalendar(tx);

  const [booking] = await tx
    .select({
      status: bookings.status,
      startsAt: bookings.startsAt,
      purchaseId: bookings.purchaseId,
      creditConsumed: bookings.creditConsumed,
    })
    .from(bookings)
    .where(eq(bookings.id, bookingId));
  if (!booking) return { ok: false, reason: "not-found" };
  if (booking.status === "cancelled") {
    return {
      ok: true,
      alreadyCancelled: true,
      creditConsumed: booking.creditConsumed,
    };
  }
  if (booking.status === "pending") return { ok: false, reason: "unpaid-hold" };
  if (booking.startsAt <= now) return { ok: false, reason: "started" };

  // A kickoff call is not booked with a credit, so there is none to use up.
  const consumed = creditConsumed && booking.purchaseId !== null;
  await tx
    .update(bookings)
    .set({ status: "cancelled", cancelledAt: now, creditConsumed: consumed })
    .where(eq(bookings.id, bookingId));
  return { ok: true, alreadyCancelled: false, creditConsumed: consumed };
}
