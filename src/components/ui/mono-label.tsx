import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const tones = {
  muted: "text-muted",
  accent: "text-accent",
  text: "text-text",
  success: "text-success",
  warning: "text-warning",
  disabled: "text-disabled",
};

interface MonoLabelProps extends HTMLAttributes<HTMLElement> {
  as?: "span" | "p" | "div" | "figcaption";
  size?: "sm" | "md";
  tone?: keyof typeof tones;
}

export function MonoLabel({
  as: Tag = "span",
  size = "md",
  tone = "muted",
  className,
  ...props
}: MonoLabelProps) {
  return (
    <Tag
      className={cn(
        size === "sm" ? "type-label-sm" : "type-label",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
