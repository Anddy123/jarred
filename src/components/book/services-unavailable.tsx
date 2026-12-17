import { BookingFrame } from "./booking-frame";
import { MessageCoach } from "./message-coach";
import { StepHeading } from "./step-motion";

/** /book while the coach has no service on the site. */
export function ServicesUnavailable({
  brand,
  instagram,
}: {
  brand: string;
  instagram: string;
}) {
  return (
    <BookingFrame brand={brand} step={1} aside={null}>
      <StepHeading
        animated={false}
        title="Booking is paused"
        intro="There is nothing to book online right now. Check back soon, or ask the coach."
      />
      <MessageCoach instagram={instagram}>to ask about training</MessageCoach>
    </BookingFrame>
  );
}
