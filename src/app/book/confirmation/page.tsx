import type { Metadata } from "next";
import { BookingFrame } from "@/components/book/booking-frame";
import { BookingSummary } from "@/components/book/booking-summary";
import {
  ConfirmationStep,
  type ConfirmationView,
} from "@/components/book/confirmation-step";
import { getConfirmation } from "@/data/booking/confirmation";
import { getCancellationHours, getSiteContent } from "@/data/queries";
import { formatPrice } from "@/lib/format";

export const metadata: Metadata = {
  title: "Your booking",
  robots: { index: false, follow: false },
  // The URL names a Checkout session; don't pass it on to other sites.
  referrer: "same-origin",
};

export const instant = false;

export default async function ConfirmationPage({
  searchParams,
}: PageProps<"/book/confirmation">) {
  const { session_id: sessionId } = await searchParams;
  const [confirmation, site, cancellationHours] = await Promise.all([
    getConfirmation(sessionId),
    getSiteContent(),
    getCancellationHours(),
  ]);
  const view: ConfirmationView = confirmation ?? { status: "unknown" };

  return (
    <BookingFrame
      brand={site.brand}
      step={4}
      aside={
        confirmation && (
          <BookingSummary
            serviceName={confirmation.serviceName}
            rows={[
              { term: "Date", value: confirmation.dayLabel },
              { term: "Time", value: confirmation.timeLabel },
              { term: "Where", value: confirmation.where },
            ]}
            total={formatPrice(confirmation.amountCents)}
            cancellationHours={cancellationHours}
          />
        )
      }
    >
      <ConfirmationStep view={view} />
    </BookingFrame>
  );
}
