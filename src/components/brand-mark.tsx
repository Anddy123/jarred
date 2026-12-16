import { cn } from "@/lib/utils";

export function BrandMark({
  brand,
  className,
}: {
  brand: string;
  className?: string;
}) {
  return (
    <span className={cn("type-display font-black", className)}>
      {brand}
      <span className="text-accent">.</span>
    </span>
  );
}
