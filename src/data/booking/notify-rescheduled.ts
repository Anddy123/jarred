import "server-only";
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { getDb, schema } from "@/db";
import { BookingRescheduled } from "@/emails/booking-rescheduled";
import { CoachSessionChanged } from "@/emails/coach-session-changed";
import { PORTAL_PREFIX } from "@/lib/auth/access";
import { buildCalendarFile } from "@/lib/calendar-file";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site-url";
import { formatSessionTime } from "../schedule";

const label = (at: Date) => {
  const { day, time } = formatSessionTime(at);
  return `${day} at ${time}`;
};

/**
 * Tells the client and the coach a session has moved. Run it after the move has
 * committed. One email failing doesn't stop the other; failures are logged.
 */
export async function sendBookingRescheduled(
  bookingId: string,
  from: Date,
  by: "coach" | "client",
): Promise<void> {
  const db = getDb();
  const { bookings, services, siteContent } = schema;
  const [[row], [site]] = await Promise.all([
    db
      .select({ booking: bookings, service: services })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .where(eq(bookings.id, bookingId)),
    db.select({ brand: siteContent.brand }).from(siteContent).limit(1),
  ]);
  if (!row) throw new Error(`Booking ${bookingId} not found`);
  const { booking, service } = row;

  const brand = site?.brand ?? "";
  const was = label(from);
  const when = label(booking.startsAt);
  // One key per move, so moving it again sends again.
  const move = `${booking.id}-${booking.startsAt.getTime()}`;
  const coach = process.env.OWNER_EMAIL;

  const results = await Promise.allSettled([
    sendEmail({
      to: booking.contactEmail,
      replyTo: coach,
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
      attachments: [
        {
          filename: "session.ics",
          contentType: "text/calendar",
          // The same uid as the booking's first invite, so calendars update it.
          content: buildCalendarFile({
            uid: booking.id,
            title: service.name,
            location: service.booking.where,
            startsAt: booking.startsAt.toISOString(),
            minutes:
              (booking.endsAt.getTime() - booking.startsAt.getTime()) / 60_000,
          }),
        },
      ],
      idempotencyKey: `rescheduled-${move}`,
    }),
    coach
      ? sendEmail({
          to: coach,
          replyTo: booking.contactEmail,
          subject: `Moved: ${booking.contactName}, now ${when}`,
          react: createElement(CoachSessionChanged, {
            brand,
            serviceName: service.name,
            client: {
              name: booking.contactName,
              email: booking.contactEmail,
              phone: booking.contactPhone,
            },
            change: { kind: "moved", was, when, by },
          }),
          idempotencyKey: `coach-rescheduled-${move}`,
        })
      : Promise.reject(new Error("OWNER_EMAIL is not set")),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[booking] reschedule email not sent", result.reason);
    }
  }
}
