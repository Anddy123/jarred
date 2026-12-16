import type { Metadata } from "next";
import { BookingFlow } from "@/components/book/booking-flow";
import {
  getBookingDays,
  getLiveServices,
  getSiteContent,
} from "@/data/queries";

export const metadata: Metadata = { title: "Book and pay" };

export default async function BookPage() {
  const [services, days, site] = await Promise.all([
    getLiveServices(),
    getBookingDays(),
    getSiteContent(),
  ]);

  return (
    <BookingFlow
      brand={site.brand}
      cancellationHours={site.cancellationHours}
      services={services}
      days={days}
    />
  );
}
