import "server-only";
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { getDb, schema } from "@/db";
import { BookingCancelled } from "@/emails/booking-cancelled";
import { PORTAL_PREFIX } from "@/lib/auth/access";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site-url";
import { formatSessionTime } from "../schedule";
import { isBeforeExpiry } from "./balance-rules";

/**
 * Tells the client their coach cancelled. Run it after the cancellation has
 * committed. Throws if the email can't be sent.
 */
export async function sendBookingCancelled(
  bookingId: string,
  now = new Date(),
): Promise<void> {
  const db = getDb();
  const { bookings, services, purchases, siteContent } = schema;
  const [[row], [site]] = await Promise.all([
    db
      .select({ booking: bookings, service: services, purchase: purchases })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .leftJoin(purchases, eq(bookings.purchaseId, purchases.id))
      .where(eq(bookings.id, bookingId)),
    db.select({ brand: siteContent.brand }).from(siteContent).limit(1),
  ]);
  if (!row) throw new Error(`Booking ${bookingId} not found`);
  const { booking, service, purchase } = row;

  const { day, time } = formatSessionTime(booking.startsAt);
  const when = `${day} at ${time}`;
  const spendable =
    purchase?.status === "active" && isBeforeExpiry(purchase.expiresAt, now);
  const credit = booking.creditConsumed
    ? "used"
    : spendable
      ? "returned"
      : "none";

  await sendEmail({
    to: booking.contactEmail,
    replyTo: process.env.OWNER_EMAIL,
    subject: `Cancelled: ${service.name}, ${when}`,
    react: createElement(BookingCancelled, {
      brand: site?.brand ?? "",
      clientName: booking.contactName,
      serviceName: service.name,
      when,
      credit,
      useBefore: purchase?.expiresAt
        ? formatSessionTime(purchase.expiresAt).day
        : null,
      portalUrl: `${siteUrl()}${PORTAL_PREFIX}`,
    }),
    idempotencyKey: `cancelled-${booking.id}`,
  });
}
