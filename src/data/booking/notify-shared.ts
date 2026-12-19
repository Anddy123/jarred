import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { buildCalendarFile } from "@/lib/calendar-file";

// What the booking emails share: one read of the booking with its service,
// purchase and the brand, the client's contact card, and the calendar invite.

type BookingRow = typeof schema.bookings.$inferSelect;
type ServiceRow = typeof schema.services.$inferSelect;

export async function readBrand(): Promise<string> {
  const { siteContent } = schema;
  const [site] = await getDb()
    .select({ brand: siteContent.brand })
    .from(siteContent)
    .limit(1);
  return site?.brand ?? "";
}

/** The booking, its service and purchase (if any), and the brand. */
export async function loadBookingForEmail(bookingId: string) {
  const { bookings, services, purchases } = schema;
  const [[row], brand] = await Promise.all([
    getDb()
      .select({ booking: bookings, service: services, purchase: purchases })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .leftJoin(purchases, eq(bookings.purchaseId, purchases.id))
      .where(eq(bookings.id, bookingId)),
    readBrand(),
  ]);
  if (!row) throw new Error(`Booking ${bookingId} not found`);
  return { ...row, brand };
}

/** The client as the coach's emails show them. */
export function clientContact(booking: BookingRow) {
  return {
    name: booking.contactName,
    email: booking.contactEmail,
    phone: booking.contactPhone,
  };
}

/** The .ics invite. Its uid is the booking's, so a moved session updates it. */
export function sessionInvite(booking: BookingRow, service: ServiceRow) {
  return {
    filename: "session.ics",
    contentType: "text/calendar",
    content: buildCalendarFile({
      uid: booking.id,
      title: service.name,
      location: service.booking.where,
      startsAt: booking.startsAt.toISOString(),
      minutes: (booking.endsAt.getTime() - booking.startsAt.getTime()) / 60_000,
    }),
  };
}
