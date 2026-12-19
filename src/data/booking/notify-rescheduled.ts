import "server-only";
import { createElement } from "react";
import { BookingRescheduled } from "@/emails/booking-rescheduled";
import { CoachSessionChanged } from "@/emails/coach-session-changed";
import { PORTAL_PREFIX } from "@/lib/auth/access";
import { ownerEmail, requireOwnerEmail } from "@/lib/auth/owner-email";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site-url";
import { formatSessionLabel } from "../schedule";
import {
  clientContact,
  loadBookingForEmail,
  sessionInvite,
} from "./notify-shared";

/**
 * Tells the client and the coach a session has moved. Run it after the move has
 * committed. One email failing doesn't stop the other; failures are logged.
 */
export async function sendBookingRescheduled(
  bookingId: string,
  from: Date,
  by: "coach" | "client",
): Promise<void> {
  const { booking, service, brand } = await loadBookingForEmail(bookingId);

  const was = formatSessionLabel(from);
  const when = formatSessionLabel(booking.startsAt);
  // One key per move, so moving it again sends again.
  const move = `${booking.id}-${booking.startsAt.getTime()}`;
  const coach = ownerEmail();

  const results = await Promise.allSettled([
    sendEmail({
      to: booking.contactEmail,
      replyTo: coach ?? undefined,
      subject: `New time: ${service.name}, ${when}`,
      react: createElement(BookingRescheduled, {
        brand,
        clientName: booking.contactName,
        serviceName: service.name,
        where: service.booking.where,
        was,
        when,
        by,
        portalUrl: `${siteUrl()}${PORTAL_PREFIX}`,
      }),
      attachments: [sessionInvite(booking, service)],
      idempotencyKey: `rescheduled-${move}`,
    }),
    (async () =>
      sendEmail({
        to: requireOwnerEmail(),
        replyTo: booking.contactEmail,
        subject: `Moved: ${booking.contactName}, now ${when}`,
        react: createElement(CoachSessionChanged, {
          brand,
          serviceName: service.name,
          client: clientContact(booking),
          change: { kind: "moved", was, when, by },
        }),
        idempotencyKey: `coach-rescheduled-${move}`,
      }))(),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[booking] reschedule email not sent", result.reason);
    }
  }
}
