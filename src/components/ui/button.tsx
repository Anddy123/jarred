import { cva, type VariantProps } from "class-variance-authority";
import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva("press inline-block rounded-[2px] text-center", {
  variants: {
    variant: {
      primary: "bg-accent font-bold text-bg",
      secondary: "border border-line-strong font-semibold text-text",
      link: "rounded-none font-bold text-accent",
    },
    size: {
      none: "",
      sm: "relative px-[14px] py-[10px] text-[14px] after:absolute after:inset-x-0 after:-inset-y-[4px]",
      md: "px-[20px] py-[14px] text-[16px]",
      lg: "px-[28px] py-[18px] text-[17px]",
    },
  },
  defaultVariants: { variant: "primary", size: "md" },
});

type ButtonVariants = VariantProps<typeof buttonVariants>;

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & ButtonVariants) {
  return (
    <button
      type={type}
      className={cn(
        buttonVariants({ variant, size }),
        "disabled:cursor-not-allowed disabled:opacity-35",
        className,
      )}
      {...props}
    />
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & ButtonVariants) {
  return (
    <Link
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export function Arrow() {
  return (
    <span aria-hidden="true" className="arrow">
      →
    </span>
  );
}
