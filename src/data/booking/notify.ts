import "server-only";
import { createElement } from "react";
import { getDb } from "@/db";
import { BookingReceipt } from "@/emails/booking-receipt";
import { CoachNewBooking } from "@/emails/coach-new-booking";
import { LOGIN_PATH } from "@/lib/auth/access";
import { provisionSignIn } from "@/lib/auth/provision";
import { requireOwnerEmail } from "@/lib/auth/owner-email";
import { sendEmail } from "@/lib/email";
import { formatPrice } from "@/lib/format";
import { siteUrl } from "@/lib/site-url";
import { linkClientToUser } from "../clients";
import { formatSessionLabel } from "../schedule";
import { readSchedule } from "./calendar";
import {
  clientContact,
  loadBookingForEmail,
  sessionInvite,
} from "./notify-shared";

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
  const { booking, service, purchase, brand } =
    await loadBookingForEmail(bookingId);

  const [{ rules }, signInUrl] = await Promise.all([
    readSchedule(getDb(), new Date()),
    // Someone booking from the portal already has their access.
    amountPaidCents === null
      ? null
      : signInUrlFor(booking.clientId, booking.contactEmail),
  ]);
  const subscription = service.type === "sub";
  let amountPaid: string | null = null;
  if (amountPaidCents !== null) {
    amountPaid = formatPrice(purchase?.amountPaidCents ?? amountPaidCents);
    if (subscription) amountPaid += " for the first month";
  }
  const shared = {
    brand,
    serviceName: service.name,
    when: formatSessionLabel(booking.startsAt),
    amountPaid,
    slotKept,
  };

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
      attachments: slotKept ? [sessionInvite(booking, service)] : undefined,
      idempotencyKey: `receipt-${booking.id}`,
    }),
    (async () =>
      sendEmail({
        to: requireOwnerEmail(),
        replyTo: booking.contactEmail,
        subject: slotKept
          ? `New booking: ${booking.contactName}, ${shared.when}`
          : `Needs a new time: ${booking.contactName}`,
        react: createElement(CoachNewBooking, {
          ...shared,
          client: {
            ...clientContact(booking),
            goal: booking.goal,
            notes: booking.notes,
          },
        }),
        idempotencyKey: `coach-${booking.id}`,
      }))(),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[booking] email not sent", result.reason);
    }
  }
}
