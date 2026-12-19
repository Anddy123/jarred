import type { ComponentProps, ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";

export function InfoCard({
  label,
  linkText,
  href = "/book",
  children,
}: {
  label: string;
  linkText: string;
  href?: ComponentProps<typeof ButtonLink>["href"];
  children: ReactNode;
}) {
  return (
    <div className="border border-line p-[16px]">
      <MonoLabel as="div" size="sm">
        {label}
      </MonoLabel>
      {children}
      <ButtonLink
        href={href}
        variant="link"
        size="none"
        className="relative mt-[10px] py-[6px] text-[14px] [--press-scale:0.95] [--press-time:140ms] after:absolute after:-inset-x-[8px] after:-inset-y-[9px]"
      >
        {linkText}
      </ButtonLink>
    </div>
  );
}
