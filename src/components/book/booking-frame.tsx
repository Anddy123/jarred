"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { cn } from "@/lib/utils";

const stepLabels = ["01 Service", "02 Time", "03 Details & pay"];
const wrap = "mx-auto box-content max-w-[1200px] px-[clamp(20px,4vw,48px)]";

function stepColor(number: number, step: number) {
  if (step === 4) return "text-muted";
  if (number === step) return "text-accent";
  return number < step ? "text-text" : "text-disabled";
}

/** Header, progress and summary column around every booking step. */
export function BookingFrame({
  brand,
  step,
  aside,
  children,
}: {
  brand: string;
  /** 1–3, or 4 once the visitor has paid. */
  step: number;
  aside: ReactNode;
  children: ReactNode;
}) {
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
            <main className="min-w-0 flex-[999_1_560px]">{children}</main>
            {aside}
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}
