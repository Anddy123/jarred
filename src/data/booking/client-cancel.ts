import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { cancelBooking } from "./cancel";
import { cancelOutcome, type CancelOutcome } from "./cancel-window";
import { lockCalendar, readSchedule } from "./calendar";

export type ClientCancelResult =
  | {
      ok: true;
      /** It was cancelled before this call: nothing changed, send no email. */
      alreadyCancelled: boolean;
      outcome: CancelOutcome;
    }
  | { ok: false; reason: "not-found" | "started" };

function recordedOutcome(booking: {
  purchaseId: string | null;
  creditConsumed: boolean;
}): CancelOutcome {
  if (booking.purchaseId === null) return "slot-only";
  return booking.creditConsumed ? "credit-used" : "credit-back";
}

/**
 * A client cancels one of their own confirmed sessions. Whether the credit comes
 * back is decided here, under the calendar lock, against the server clock and
 * the late-cancel window as saved. Email after the commit.
 */
export async function cancelOwnBooking(
  clientId: string,
  bookingId: string,
  now = new Date(),
): Promise<ClientCancelResult> {
  const { bookings } = schema;
  return getDb().transaction(async (tx): Promise<ClientCancelResult> => {
    await lockCalendar(tx);
    const [booking] = await tx
      .select({
        status: bookings.status,
        startsAt: bookings.startsAt,
        purchaseId: bookings.purchaseId,
        creditConsumed: bookings.creditConsumed,
      })
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), eq(bookings.clientId, clientId)));
    // An unpaid hold is nobody's session yet.
    if (!booking || booking.status === "pending") {
      return { ok: false, reason: "not-found" };
    }
    if (booking.status === "cancelled") {
      return {
        ok: true,
        alreadyCancelled: true,
        outcome: recordedOutcome(booking),
      };
    }

    const { rules } = await readSchedule(tx, now);
    const outcome = cancelOutcome(
      { startsAt: booking.startsAt, paid: booking.purchaseId !== null },
      now,
      rules.lateCancelHours,
    );
    const result = await cancelBooking(tx, {
      bookingId,
      now,
      creditConsumed: outcome === "credit-used",
    });
    if (!result.ok) {
      return {
        ok: false,
        reason: result.reason === "started" ? "started" : "not-found",
      };
    }
    return { ok: true, alreadyCancelled: false, outcome };
  });
}
