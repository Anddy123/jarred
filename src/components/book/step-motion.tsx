"use client";

import { m } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const ease = [0.23, 1, 0.32, 1] as const;

function riseProps(animated: boolean, duration: number, delay = 0) {
  return {
    initial: animated ? { opacity: 0, y: 12 } : (false as const),
    animate: { opacity: 1, y: 0 },
    transition: { duration, delay, ease },
  };
}

// On first paint (`animated` false) CSS runs the entrance, so step 1 shows without JavaScript.
const firstPaint = "rise [--rise:12px] [animation-duration:420ms]";

export function StepHeading({
  animated,
  title,
  intro,
  className,
  introClassName,
}: {
  animated: boolean;
  title: string;
  intro: string;
  className?: string;
  introClassName?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!animated) return;
    window.scrollTo({ top: 0 });
    ref.current?.focus({ preventScroll: true });
  }, [animated]);

  return (
    <>
      <m.h1
        ref={ref}
        tabIndex={-1}
        className={cn(
          "mb-[12px] type-display text-[clamp(48px,6vw,80px)] font-black outline-none",
          !animated && firstPaint,
          className,
        )}
        {...riseProps(animated, 0.42)}
      >
        {title}
      </m.h1>
      <m.p
        className={cn(
          "mb-[36px] text-[17px] text-muted",
          !animated && `${firstPaint} [animation-delay:40ms]`,
          introClassName,
        )}
        {...riseProps(animated, 0.42, 0.04)}
      >
        {intro}
      </m.p>
    </>
  );
}

export function StaggerItem({
  animated,
  index,
  className,
  children,
}: {
  animated: boolean;
  index: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <m.div
      className={className}
      {...riseProps(animated, 0.38, Math.min(index, 5) * 0.04)}
    >
      {children}
    </m.div>
  );
}
