import Image from "next/image";
import { cn } from "@/lib/utils";

interface PictureSlotProps {
  src?: string | null;
  alt: string;
  placeholder: string;
  sizes?: string;
  className?: string;
}

export function PictureSlot({
  src,
  alt,
  placeholder,
  sizes = "100vw",
  className,
}: PictureSlotProps) {
  return (
    <div
      className={cn(
        "relative flex w-full items-center justify-center overflow-hidden bg-surface-2 text-[14px] text-faint",
        className,
      )}
    >
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          className="object-cover"
        />
      ) : (
        placeholder
      )}
    </div>
  );
}
