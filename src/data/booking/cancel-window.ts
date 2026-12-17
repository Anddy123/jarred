// The late-cancel window, as the coach saved it in the "Late-cancel window"
// availability rule. Pure: the callers pass the server clock and the rule.

const HOUR = 60 * 60 * 1000;

/**
 * Whether `now` is inside the window before a session. "Up to 24 hours before"
 * includes the 24th hour itself, so exactly the window before is still free.
 */
export function isLateCancel(
  startsAt: Date,
  now: Date,
  lateCancelHours: number,
): boolean {
  return startsAt.getTime() - now.getTime() < lateCancelHours * HOUR;
}

/**
 * credit-back: the session returns to the balance. credit-used: it counts as
 * used. slot-only: there was no credit (a kickoff call), so only the time frees.
 */
export type CancelOutcome = "credit-back" | "credit-used" | "slot-only";

export function cancelOutcome(
  booking: {
    startsAt: Date;
    /** Booked with a purchase's credit. */ paid: boolean;
  },
  now: Date,
  lateCancelHours: number,
): CancelOutcome {
  if (!booking.paid) return "slot-only";
  return isLateCancel(booking.startsAt, now, lateCancelHours)
    ? "credit-used"
    : "credit-back";
}

/** A client may move a session only while cancelling it would be free. */
export function canClientReschedule(
  startsAt: Date,
  now: Date,
  lateCancelHours: number,
): boolean {
  return !isLateCancel(startsAt, now, lateCancelHours);
}
