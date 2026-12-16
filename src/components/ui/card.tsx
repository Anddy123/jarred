import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

interface CardProps extends ComponentProps<"div"> {
  as?: "div" | "figure" | "section";
  variant?: "default" | "featured" | "panel";
}

const variants = {
  default: "hover-card border-line",
  featured: "border-accent bg-surface",
  panel: "border-line bg-surface",
};

export function Card({
  as: Tag = "div",
  variant = "default",
  className,
  ...props
}: CardProps) {
  return (
    <Tag className={cn("border", variants[variant], className)} {...props} />
  );
}
