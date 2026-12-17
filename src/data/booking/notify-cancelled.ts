import "server-only";
import { createElement } from "react";
import { BookingCancelled } from "@/emails/booking-cancelled";
import { CoachSessionChanged } from "@/emails/coach-session-changed";
import { PORTAL_PREFIX } from "@/lib/auth/access";
import { ownerEmail } from "@/lib/auth/owner-email";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site-url";
import { formatSessionLabel, formatSessionTime } from "../schedule";
import { isBeforeExpiry } from "./balance-rules";
import { clientContact, loadBookingForEmail } from "./notify-shared";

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
  const { booking, service, purchase, brand } =
    await loadBookingForEmail(bookingId);

  const when = formatSessionLabel(booking.startsAt);
  const spendable =
    purchase?.status === "active" && isBeforeExpiry(purchase.expiresAt, now);
  const credit = booking.creditConsumed
    ? "used"
    : spendable
      ? "returned"
      : "none";
  const coach = ownerEmail();
  const toCoach =
    by === "client" && coach
      ? sendEmail({
          to: coach,
          replyTo: booking.contactEmail,
          subject: `Cancelled: ${booking.contactName}, ${when}`,
          react: createElement(CoachSessionChanged, {
            brand,
            serviceName: service.name,
            client: clientContact(booking),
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
      replyTo: coach ?? undefined,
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
