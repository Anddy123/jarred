import { MonoLabel } from "@/components/ui/mono-label";
import type { ContentSection } from "@/data/types";

export function PhonePreview({ section }: { section: ContentSection }) {
  const [title, body, button] = section.fields.map((field) => field.value);

  return (
    <section aria-label="Preview" className="min-w-0 flex-[2_1_320px]">
      <div className="mb-[10px] flex justify-between gap-[12px]">
        <MonoLabel size="sm">Preview · phone</MonoLabel>
        <MonoLabel size="sm">{section.name}</MonoLabel>
      </div>
      <div className="box-content max-w-[360px] rounded-[20px] border border-line bg-bg px-[22px] py-[28px]">
        <MonoLabel as="p" size="sm" tone="accent" className="mb-[16px]">
          {section.kicker}
        </MonoLabel>
        <div className="type-display text-[48px] font-black break-words whitespace-pre-line">
          {title}
        </div>
        <p className="mt-[18px] text-[15px] leading-[1.55] break-words text-text-2">
          {body}
        </p>
        <span className="mt-[22px] inline-block rounded-[2px] bg-accent px-[20px] py-[14px] font-bold text-bg">
          {section.name === "Hero" ? button : "Book a session"}
        </span>
      </div>
    </section>
  );
}
