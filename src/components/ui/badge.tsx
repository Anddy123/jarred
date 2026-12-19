import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const variants = {
  solid: "bg-accent px-[8px] py-[4px] text-bg",
  outline: "border border-line-strong px-[14px] py-[10px] text-text",
};

export function Badge({
  variant = "solid",
  className,
  ...props
}: ComponentProps<"span"> & { variant?: keyof typeof variants }) {
  return (
    <span
      className={cn("type-label", variants[variant], className)}
      {...props}
    />
  );
}
