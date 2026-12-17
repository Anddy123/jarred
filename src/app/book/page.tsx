import type { Metadata } from "next";
import { cookies } from "next/headers";
import { BookingFlow } from "@/components/book/booking-flow";
import { ServicesUnavailable } from "@/components/book/services-unavailable";
import { checkoutHandlerFor } from "@/data/booking/handlers";
import { findPendingHold } from "@/data/booking/holds";
import {
  getBookingDays,
  getCancellationHours,
  getLiveServices,
  getSiteContent,
} from "@/data/queries";
import { HOLD_COOKIE } from "./hold-cookie";

export const metadata: Metadata = { title: "Book and pay" };

// The open times must be current, so the page is rendered per request.
export const instant = false;

export default async function BookPage() {
  const ownHold = await findPendingHold(
    (await cookies()).get(HOLD_COOKIE)?.value,
  );
  const [services, site, cancellationHours] = await Promise.all([
    getLiveServices(),
    getSiteContent(),
    getCancellationHours(),
  ]);
  if (services.length === 0) {
    return (
      <ServicesUnavailable brand={site.brand} instagram={site.instagram} />
    );
  }
  const lengths = new Set(services.map((service) => service.minutes));

  return (
    <BookingFlow
      brand={site.brand}
      instagram={site.instagram}
      cancellationHours={cancellationHours}
      services={services}
      bookableIds={services
        .filter((service) => checkoutHandlerFor(service.type))
        .map((service) => service.id)}
      daysByMinutes={await getBookingDays([...lengths], ownHold)}
    />
  );
}
