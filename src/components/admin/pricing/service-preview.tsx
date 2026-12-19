import { MonoLabel } from "@/components/ui/mono-label";
import { cn } from "@/lib/utils";
import { describe, type Draft } from "./draft";

export function ServicePreview({ draft }: { draft: Draft }) {
  const { typeLabel, price, unit, finePrint } = describe(draft);

  return (
    <section aria-label="Live preview" className="min-w-0 flex-[2_1_300px]">
      <MonoLabel as="div" size="sm" className="mb-[10px]">
        Preview · how clients see it
      </MonoLabel>
      <div
        key={draft.id}
        className={cn(
          "swap-in flex flex-col gap-[14px] border p-[28px] transition-[border-color] duration-200 ease-[ease]",
          draft.badge ? "border-accent" : "border-line",
        )}
      >
        <div className="flex justify-between gap-[8px]">
          <MonoLabel size="sm">{typeLabel}</MonoLabel>
          <MonoLabel size="sm" tone="accent">
            {draft.badge}
          </MonoLabel>
        </div>
        <div className="type-display text-[30px] font-extrabold wrap-break-word">
          {draft.name}
        </div>
        <div className="type-display text-[56px] font-black">
          {price}
          <span className="text-[22px] text-muted">{unit}</span>
        </div>
        <p className="text-[14px] leading-[1.55] wrap-break-word text-muted">
          {draft.description}
        </p>
        <p className="text-[13px] text-faint">{finePrint}</p>
        <span className="mt-[6px] rounded-[2px] bg-accent p-[14px] text-center font-bold text-bg">
          Book
        </span>
      </div>
    </section>
  );
}
