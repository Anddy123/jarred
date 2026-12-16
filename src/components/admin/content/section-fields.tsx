import { TextareaField } from "@/components/ui/field";
import { MonoLabel } from "@/components/ui/mono-label";
import { PictureSlot } from "@/components/ui/picture-slot";
import type { ContentSection } from "@/data/types";

export function SectionFields({
  section,
  onFieldChange,
}: {
  section: ContentSection;
  onFieldChange: (label: string, value: string) => void;
}) {
  return (
    <section aria-label="Edit section" className="min-w-0 flex-[3_1_440px]">
      <div className="stagger flex flex-col gap-[18px] [--rise:8px] [--stagger-time:300ms] [&>:nth-child(n+3)]:[--n:2]">
        {section.fields.map((field) => (
          <TextareaField
            key={field.label}
            label={field.label}
            value={field.value}
            onValueChange={(value) => onFieldChange(field.label, value)}
            size="sm"
            showCounter
            controlClassName="leading-[1.5]"
            maxLength={field.max}
            rows={field.rows}
          />
        ))}
        <div className="flex flex-col gap-[8px]">
          <MonoLabel size="sm">Photo</MonoLabel>
          <PictureSlot
            alt=""
            placeholder="Drop a photo · auto-cropped and compressed"
            className="aspect-video border border-dashed border-line-strong"
          />
        </div>
      </div>
      <p className="mt-[20px] text-[13px] leading-[1.5] text-faint">
        Character limits keep the layout from breaking on phones. Need a new
        section or a layout change? That one goes to your developer.
      </p>
    </section>
  );
}
