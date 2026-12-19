import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { formatSessionTime } from "../schedule";

const { bookings, services, purchases, subscriptions } = schema;

const sessionIdSchema = z
  .string()
  .max(255)
  .regex(/^cs_[A-Za-z0-9_]+$/);

/**
 * - processing: paid on Stripe, the webhook hasn't arrived yet
 * - confirmed: on the calendar
 * - slot-lost: paid, but the time was gone; the session is still owed
 * - closed: the checkout lapsed unpaid, or the booking was cancelled or refunded since
 */
export type ConfirmationStatus =
  "processing" | "confirmed" | "slot-lost" | "closed";

export interface Confirmation {
  status: ConfirmationStatus;
  uid: string;
  serviceName: string;
  where: string;
  startsAt: string;
  minutes: number;
  dayLabel: string;
  timeLabel: string;
  amountCents: number;
}

function statusOf(row: {
  status: "pending" | "confirmed" | "cancelled";
  purchaseId: string | null;
  purchaseStatus: "active" | "refunded" | null;
  subscriptionId: string | null;
  holdExpiresAt: Date | null;
}): ConfirmationStatus {
  if (row.status === "pending") return "processing";
  if (row.status === "confirmed") return "confirmed";
  if (row.purchaseStatus === "refunded") return "closed"; // Nothing is owed.
  // Confirming clears the hold, so a paid booking that still has one never was.
  const paid = row.purchaseId ?? row.subscriptionId;
  return paid && row.holdExpiresAt ? "slot-lost" : "closed";
}

/**
 * The booking behind a Checkout session. Anyone holding the link can open this,
 * so it must never return who booked.
 */
export async function getConfirmation(
  sessionId: unknown,
): Promise<Confirmation | null> {
  const parsed = sessionIdSchema.safeParse(sessionId);
  if (!parsed.success) return null;

  const [row] = await getDb()
    .select({
      id: bookings.id,
      status: bookings.status,
      purchaseId: bookings.purchaseId,
      purchaseStatus: purchases.status,
      subscriptionId: subscriptions.id,
      holdExpiresAt: bookings.holdExpiresAt,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      serviceName: services.name,
      booking: services.booking,
      priceCents: services.priceCents,
      paidCents: purchases.amountPaidCents,
      firstPaymentCents: subscriptions.firstPaymentCents,
    })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .leftJoin(purchases, eq(bookings.purchaseId, purchases.id))
    .leftJoin(
      subscriptions,
      eq(
        subscriptions.stripeCheckoutSessionId,
        bookings.stripeCheckoutSessionId,
      ),
    )
    .where(eq(bookings.stripeCheckoutSessionId, parsed.data));
  if (!row) return null;

  const { day, time } = formatSessionTime(row.startsAt);
  return {
    status: statusOf(row),
    uid: row.id,
    serviceName: row.serviceName,
    where: row.booking.where,
    startsAt: row.startsAt.toISOString(),
    minutes: (row.endsAt.getTime() - row.startsAt.getTime()) / 60_000,
    dayLabel: day,
    timeLabel: time,
    amountCents: row.paidCents ?? row.firstPaymentCents ?? row.priceCents,
  };
}
