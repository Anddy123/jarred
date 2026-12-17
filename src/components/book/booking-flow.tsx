"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { startBooking } from "@/app/book/actions";
import { Button } from "@/components/ui/button";
import type { BookingDay, Service } from "@/data/types";
import { formatPrice } from "@/lib/format";
import { BookingFrame } from "./booking-frame";
import { BookingSummary } from "./booking-summary";
import { DetailsStep, goals, type BookingDetails } from "./details-step";
import { ServiceStep } from "./service-step";
import { TimeStep } from "./time-step";

const formId = "booking-details";

const firstOpenDay = (days: BookingDay[]) =>
  days.find((item) => item.slots.some((slot) => !slot.taken)) ?? days[0];

export function BookingFlow({
  brand,
  instagram,
  cancellationHours,
  services,
  bookableIds,
  daysByMinutes,
}: {
  brand: string;
  instagram: string;
  cancellationHours: number;
  services: Service[];
  /** Services that can be bought online so far. */
  bookableIds: string[];
  /** Open times depend on how long the session is. */
  daysByMinutes: Record<number, BookingDay[]>;
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [animated, setAnimated] = useState(false);
  const [serviceId, setServiceId] = useState(services[0].id);
  const [pickedDayId, setPickedDayId] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<BookingDetails>({
    name: "",
    email: "",
    phone: "",
    goal: goals[0],
    notes: "",
    agreed: false,
  });

  const service = services.find((item) => item.id === serviceId) ?? services[0];
  const days = daysByMinutes[service.minutes];
  const day =
    days.find((item) => item.id === pickedDayId) ?? firstOpenDay(days);
  const slot = day.slots.find(
    (item) => item.startsAt === startsAt && !item.taken,
  );
  const bookable = bookableIds.includes(service.id);
  const price =
    formatPrice(service.priceCents) +
    (service.type === "sub" ? " a month" : "");

  // Coming back from Stripe with the browser's back button can restore this page
  // frozen mid-payment, with old times.
  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      setPaying(false);
      router.refresh();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [router]);

  function goTo(next: number) {
    setAnimated(true);
    setError(null);
    setStep(next);
  }

  async function pay() {
    if (!slot || paying) return;
    setPaying(true);
    setError(null);
    try {
      const result = await startBooking({
        ...details,
        serviceId: service.id,
        startsAt: slot.startsAt,
      });
      if (result.ok) {
        window.location.assign(result.url);
        return; // Stay busy until the browser leaves.
      }
      if (result.slotTaken) {
        goTo(2);
        setStartsAt(null);
        router.refresh();
      }
      setError(result.error);
    } catch {
      setError("Could not reach the server. Try again.");
    }
    setPaying(false);
  }

  const message =
    error ??
    (step === 1 && !bookable
      ? `${service.name} can't be booked online yet.`
      : null);

  return (
    <BookingFrame
      brand={brand}
      step={step}
      aside={
        <BookingSummary
          serviceName={service.name}
          rows={[
            { term: "Date", value: day.label },
            { term: "Time", value: slot?.label ?? "—" },
            { term: "Where", value: service.booking.where },
          ]}
          total={price}
          cancellationHours={cancellationHours}
        />
      }
    >
      {step === 1 && (
        <ServiceStep
          animated={animated}
          services={services}
          selected={service.id}
          onSelect={setServiceId}
        />
      )}
      {step === 2 && (
        <TimeStep
          days={days}
          day={day}
          startsAt={slot?.startsAt ?? null}
          instagram={instagram}
          onSelectDay={(id) => {
            setPickedDayId(id);
            setStartsAt(null);
          }}
          onSelectTime={setStartsAt}
        />
      )}
      {step === 3 && (
        <DetailsStep
          formId={formId}
          details={details}
          cancellationHours={cancellationHours}
          onChange={(patch) =>
            setDetails((current) => ({ ...current, ...patch }))
          }
          onSubmit={pay}
        />
      )}

      <p
        role="status"
        className="mt-[24px] text-[15px] text-warning empty:hidden"
      >
        {message}
      </p>

      <div className="mt-[40px] flex justify-between gap-[12px] border-t border-line pt-[24px]">
        <Button
          variant="secondary"
          className="px-[24px] py-[16px]"
          disabled={step === 1 || paying}
          onClick={() => goTo(step - 1)}
        >
          Back
        </Button>
        {step === 3 ? (
          <Button
            key="pay"
            type="submit"
            form={formId}
            className="px-[28px] py-[16px]"
            disabled={paying}
            aria-busy={paying}
          >
            {paying ? "Opening Stripe…" : <>Pay {price} &amp; book</>}
          </Button>
        ) : (
          <Button
            key="continue"
            className="px-[28px] py-[16px]"
            disabled={step === 1 ? !bookable : !slot}
            onClick={() => goTo(step + 1)}
          >
            Continue
          </Button>
        )}
      </div>
    </BookingFrame>
  );
}
