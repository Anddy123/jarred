import "server-only";
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { getDb, schema } from "@/db";
import { BookingReceipt } from "@/emails/booking-receipt";
import { CoachNewBooking } from "@/emails/coach-new-booking";
import { LOGIN_PATH } from "@/lib/auth/access";
import { provisionSignIn } from "@/lib/auth/provision";
import { buildCalendarFile } from "@/lib/calendar-file";
import { sendEmail } from "@/lib/email";
import { formatPrice } from "@/lib/format";
import { siteUrl } from "@/lib/site-url";
import { linkClientToUser } from "../clients";
import { formatSessionTime } from "../schedule";
import { readSchedule } from "./calendar";

/** Portal access, if Supabase is reachable. The receipt goes out either way. */
async function signInUrlFor(
  clientId: string | null,
  email: string,
): Promise<string | null> {
  try {
    const { userId, url } = await provisionSignIn(email);
    if (clientId) await linkClientToUser(clientId, userId);
    return url;
  } catch (error) {
    console.error("[booking] could not provision portal access", error);
    return null;
  }
}

interface BookingPaid {
  bookingId: string;
  slotKept: boolean;
  /** What Stripe charged, for a sale with no purchase row. */
  amountPaidCents: number;
}

/**
 * Runs after a paid booking has committed: portal access, the client's receipt
 * and the coach's alert. One email failing doesn't stop the other.
 */
export function sendBookingPaid(sale: BookingPaid): Promise<void> {
  return sendBookingEmails(sale);
}

/** The same two emails for a session booked from the portal: nothing was paid. */
export function sendSessionBooked(bookingId: string): Promise<void> {
  return sendBookingEmails({
    bookingId,
    slotKept: true,
    amountPaidCents: null,
  });
}

async function sendBookingEmails({
  bookingId,
  slotKept,
  amountPaidCents,
}: Omit<BookingPaid, "amountPaidCents"> & {
  amountPaidCents: number | null;
}): Promise<void> {
  const db = getDb();
  const { bookings, services, purchases, siteContent } = schema;
  const [row] = await db
    .select({
      booking: bookings,
      service: services,
      paidCents: purchases.amountPaidCents,
    })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .leftJoin(purchases, eq(bookings.purchaseId, purchases.id))
    .where(eq(bookings.id, bookingId));
  if (!row) throw new Error(`Booking ${bookingId} not found`);
  const { booking, service } = row;

  const [[site], { rules }, signInUrl] = await Promise.all([
    db.select({ brand: siteContent.brand }).from(siteContent).limit(1),
    readSchedule(db, new Date()),
    // Someone booking from the portal already has their access.
    amountPaidCents === null
      ? null
      : signInUrlFor(booking.clientId, booking.contactEmail),
  ]);
  const { day, time } = formatSessionTime(booking.startsAt);
  const subscription = service.type === "sub";
  let amountPaid: string | null = null;
  if (amountPaidCents !== null) {
    amountPaid = formatPrice(row.paidCents ?? amountPaidCents);
    if (subscription) amountPaid += " for the first month";
  }
  const shared = {
    brand: site?.brand ?? "",
    serviceName: service.name,
    when: `${day} at ${time}`,
    amountPaid,
    slotKept,
  };

  const coach = process.env.OWNER_EMAIL;
  const results = await Promise.allSettled([
    sendEmail({
      to: booking.contactEmail,
      subject: slotKept
        ? `You're booked: ${shared.serviceName}, ${shared.when}`
        : `Payment received: ${shared.serviceName}`,
      react: createElement(BookingReceipt, {
        ...shared,
        subscription,
        clientName: booking.contactName,
        where: service.booking.where,
        cancellationHours: rules.lateCancelHours,
        signInUrl,
        loginUrl: `${siteUrl()}${LOGIN_PATH}`,
      }),
      attachments: slotKept
        ? [
            {
              filename: "session.ics",
              contentType: "text/calendar",
              content: buildCalendarFile({
                uid: booking.id,
                title: service.name,
                location: service.booking.where,
                startsAt: booking.startsAt.toISOString(),
                minutes:
                  (booking.endsAt.getTime() - booking.startsAt.getTime()) /
                  60_000,
              }),
            },
          ]
        : undefined,
      idempotencyKey: `receipt-${booking.id}`,
    }),
    coach
      ? sendEmail({
          to: coach,
          replyTo: booking.contactEmail,
          subject: slotKept
            ? `New booking: ${booking.contactName}, ${shared.when}`
            : `Needs a new time: ${booking.contactName}`,
          react: createElement(CoachNewBooking, {
            ...shared,
            client: {
              name: booking.contactName,
              email: booking.contactEmail,
              phone: booking.contactPhone,
              goal: booking.goal,
              notes: booking.notes,
            },
          }),
          idempotencyKey: `coach-${booking.id}`,
        })
      : Promise.reject(new Error("OWNER_EMAIL is not set")),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[booking] email not sent", result.reason);
    }
  }
}
