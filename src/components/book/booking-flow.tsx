"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import type { BookingDay, Service } from "@/data/types";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BookingSummary } from "./booking-summary";
import { downloadCalendarFile } from "./calendar-file";
import { ConfirmationStep } from "./confirmation-step";
import { DetailsStep, goals, type BookingDetails } from "./details-step";
import { ServiceStep } from "./service-step";
import { TimeStep } from "./time-step";

const stepLabels = ["01 Service", "02 Time", "03 Details & pay"];
const formId = "booking-details";
const wrap = "mx-auto box-content max-w-[1200px] px-[clamp(20px,4vw,48px)]";

function stepColor(number: number, step: number) {
  if (step === 4) return "text-muted";
  if (number === step) return "text-accent";
  return number < step ? "text-text" : "text-disabled";
}

export function BookingFlow({
  brand,
  cancellationHours,
  services,
  days,
}: {
  brand: string;
  cancellationHours: number;
  services: Service[];
  days: BookingDay[];
}) {
  const [step, setStep] = useState(1);
  const [animated, setAnimated] = useState(false);
  const [serviceId, setServiceId] = useState(services[0].id);
  const [dayId, setDayId] = useState(
    () =>
      (days.find((item) => item.slots.some((slot) => !slot.taken)) ?? days[0])
        .id,
  );
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [details, setDetails] = useState<BookingDetails>({
    name: "",
    email: "",
    phone: "",
    goal: goals[0],
    notes: "",
    agreed: false,
  });

  const service = services.find((item) => item.id === serviceId) ?? services[0];
  const day = days.find((item) => item.id === dayId) ?? days[0];
  const slot = day.slots.find((item) => item.startsAt === startsAt);
  const price = formatPrice(service.priceCents);
  const timeLabel = slot?.label ?? "—";

  function goTo(next: number) {
    setAnimated(true);
    setStep(next);
  }

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen">
          <header className="border-b border-line">
            <div
              className={cn(
                wrap,
                "flex flex-wrap items-center justify-between gap-[16px] py-[16px]",
              )}
            >
              <Link href="/" className="press">
                <BrandMark brand={brand} className="text-[28px]" />
              </Link>
              <ol
                aria-label="Booking steps"
                className="flex flex-wrap gap-[24px]"
              >
                {stepLabels.map((label, index) => (
                  <li
                    key={label}
                    aria-current={index + 1 === step ? "step" : undefined}
                    className={cn("type-label", stepColor(index + 1, step))}
                  >
                    {label}
                  </li>
                ))}
              </ol>
              <Link href="/" className="press py-[12px] text-[14px] text-muted">
                ← Back to site
              </Link>
            </div>
          </header>

          <div
            className={cn(
              wrap,
              "flex flex-wrap items-start gap-[40px] pt-[56px] pb-[96px]",
            )}
          >
            <main className="min-w-0 flex-[999_1_560px]">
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
                  startsAt={startsAt}
                  onSelectDay={(id) => {
                    setDayId(id);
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
                  onSubmit={() => goTo(4)}
                />
              )}
              {step === 4 && slot && (
                <ConfirmationStep
                  serviceName={service.name}
                  dayLabel={day.label}
                  timeLabel={timeLabel}
                  onAddToCalendar={() =>
                    downloadCalendarFile({
                      title: service.name,
                      location: service.booking.where,
                      startsAt: slot.startsAt,
                      minutes: service.minutes,
                    })
                  }
                />
              )}

              {step < 4 && (
                <div className="mt-[40px] flex justify-between gap-[12px] border-t border-line pt-[24px]">
                  <Button
                    variant="secondary"
                    className="px-[24px] py-[16px]"
                    disabled={step === 1}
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
                    >
                      Pay {price} &amp; book
                    </Button>
                  ) : (
                    <Button
                      key="continue"
                      className="px-[28px] py-[16px]"
                      disabled={step === 2 && !slot}
                      onClick={() => goTo(step + 1)}
                    >
                      Continue
                    </Button>
                  )}
                </div>
              )}
            </main>

            <BookingSummary
              serviceName={service.name}
              rows={[
                { term: "Date", value: day.label },
                { term: "Time", value: timeLabel },
                { term: "Where", value: service.booking.where },
              ]}
              total={price}
              cancellationHours={cancellationHours}
            />
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}
