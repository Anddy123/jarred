import "server-only";
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { getDb, schema } from "@/db";
import { BookingCancelled } from "@/emails/booking-cancelled";
import { CoachSessionChanged } from "@/emails/coach-session-changed";
import { PORTAL_PREFIX } from "@/lib/auth/access";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site-url";
import { formatSessionTime } from "../schedule";
import { isBeforeExpiry } from "./balance-rules";

/**
 * Tells the client their session was cancelled, and the coach too when the
 * client did it. Run it after the cancellation has committed. Throws if the
 * client's email can't be sent; a failed coach email is only logged.
 */
export async function sendBookingCancelled(
  bookingId: string,
  now = new Date(),
  by: "coach" | "client" = "coach",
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
  const brand = site?.brand ?? "";

  const coach = process.env.OWNER_EMAIL;
  const toCoach =
    by === "client" && coach
      ? sendEmail({
          to: coach,
          replyTo: booking.contactEmail,
          subject: `Cancelled: ${booking.contactName}, ${when}`,
          react: createElement(CoachSessionChanged, {
            brand,
            serviceName: service.name,
            client: {
              name: booking.contactName,
              email: booking.contactEmail,
              phone: booking.contactPhone,
            },
            change: { kind: "cancelled", when, credit },
          }),
          idempotencyKey: `coach-cancelled-${booking.id}`,
        }).catch((error: unknown) => {
          console.error("[booking] coach cancellation email not sent", error);
        })
      : null;

  await Promise.all([
    toCoach,
    sendEmail({
      to: booking.contactEmail,
      replyTo: coach,
      subject: `Cancelled: ${service.name}, ${when}`,
      react: createElement(BookingCancelled, {
        brand,
        clientName: booking.contactName,
        serviceName: service.name,
        when,
        credit,
        useBefore: purchase?.expiresAt
          ? formatSessionTime(purchase.expiresAt).day
          : null,
        portalUrl: `${siteUrl()}${PORTAL_PREFIX}`,
        by,
      }),
      idempotencyKey: `cancelled-${booking.id}`,
    }),
  ]);
}
