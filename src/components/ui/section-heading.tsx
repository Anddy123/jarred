import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MonoLabel } from "./mono-label";

export function SectionHeading({
  kicker,
  className,
  children,
}: {
  kicker?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      {kicker && (
        <MonoLabel as="p" tone="accent" className="mb-[16px]">
          {kicker}
        </MonoLabel>
      )}
      <h2
        className={cn(
          "scroll-rise type-display text-[clamp(48px,6vw,88px)] font-black",
          className,
        )}
      >
        {children}
      </h2>
    </>
  );
}
