import type { BookingDay, BookingSlot } from "../types";
import {
  choosePurchase,
  isBeforeExpiry,
  type PurchaseBalance,
} from "./balance-rules";

// What a client can book with the sessions they have already paid for. Pure;
// portal-booking.ts applies the same rules again when it writes.

export type NoCreditReason = "no-sessions" | "expired";

export const NO_CREDIT: Record<
  NoCreditReason,
  { title: string; text: string }
> = {
  "no-sessions": {
    title: "No sessions left",
    text: "You have no sessions left to book. Buy more to get back on the calendar.",
  },
  expired: {
    title: "Sessions expired",
    text: "The sessions you had left have expired. Buy more to get back on the calendar.",
  },
};

/** Why nothing is left to spend, or null if something is. */
export function whyNoCredit(
  purchases: PurchaseBalance[],
  now: Date,
): NoCreditReason | null {
  if (purchases.some((purchase) => purchase.remaining > 0)) return null;
  const lostToExpiry = purchases.some(
    ({ status, used, sessions, expiresAt }) =>
      status === "active" && used < sessions && !isBeforeExpiry(expiresAt, now),
  );
  return lostToExpiry ? "expired" : "no-sessions";
}

export interface CreditSlot extends BookingSlot {
  /** What booking this time uses: "8-session pack · 60 min". */
  spends: string;
}

export interface CreditDay extends BookingDay {
  slots: CreditSlot[];
}

export interface CreditDays {
  days: CreditDay[];
  /**
   * Sessions have to start before this. Set only when it rules out a time that
   * is otherwise open.
   */
  lastStart: Date | null;
}

/**
 * The calendar as this client sees it. The purchase a time comes out of depends
 * on when it is (see `choosePurchase`), and so does the session's length.
 * `daysByMinutes` is `getBookingDays` for every length among the purchases.
 */
export function creditDays(
  purchases: PurchaseBalance[],
  daysByMinutes: Record<number, BookingDay[]>,
): CreditDays {
  const calendars = Object.entries(daysByMinutes).map(([minutes, days]) => ({
    minutes: Number(minutes),
    days,
  }));
  let tooLate = false;

  const days = (calendars[0]?.days ?? []).map((day, index): CreditDay => {
    const slots = new Map<string, CreditSlot>();
    for (const calendar of calendars) {
      for (const slot of calendar.days[index].slots) {
        const purchase = choosePurchase(purchases, new Date(slot.startsAt));
        if (!purchase) {
          tooLate ||= !slot.taken;
          slots.set(slot.startsAt, { ...slot, taken: true, spends: "" });
        } else if (purchase.minutes === calendar.minutes) {
          const spends = `${purchase.serviceName} · ${purchase.minutes} min`;
          slots.set(slot.startsAt, { ...slot, spends });
        }
      }
    }
    return {
      ...day,
      slots: [...slots.values()].sort((a, b) =>
        a.startsAt.localeCompare(b.startsAt),
      ),
    };
  });

  const expiries = purchases
    .filter((purchase) => purchase.remaining > 0)
    .map((purchase) => purchase.expiresAt?.getTime() ?? Infinity);
  return { days, lastStart: tooLate ? new Date(Math.max(...expiries)) : null };
}

/**
 * The times a booked session can move to: a time at or after its pack's expiry
 * is shown as taken. Null `expiresAt` never expires.
 */
export function beforeExpiry<Day extends BookingDay>(
  days: Day[],
  expiresAt: Date | null,
): Day[] {
  if (!expiresAt) return days;
  return days.map((day) => ({
    ...day,
    slots: day.slots.map((slot) =>
      isBeforeExpiry(expiresAt, new Date(slot.startsAt))
        ? slot
        : { ...slot, taken: true },
    ),
  }));
}

/** Shows one time as taken: where a session already is, when moving it. */
export function markTaken<Day extends BookingDay>(
  days: Day[],
  startsAt: string,
): Day[] {
  const at = Date.parse(startsAt);
  return days.map((day) => ({
    ...day,
    slots: day.slots.map((slot) =>
      Date.parse(slot.startsAt) === at ? { ...slot, taken: true } : slot,
    ),
  }));
}
