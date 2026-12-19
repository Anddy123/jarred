import { TextareaField } from "@/components/ui/field";
import type { ContentSection } from "@/data/types";
import { PhotoUpload } from "./photo-upload";

export function SectionFields({
  section,
  onFieldChange,
}: {
  section: ContentSection;
  onFieldChange: (key: string, value: string) => void;
}) {
  return (
    <section aria-label="Edit section" className="min-w-0 flex-[3_1_440px]">
      <div className="stagger flex flex-col gap-[18px] [--rise:8px] [--stagger-time:300ms] [&>:nth-child(n+3)]:[--n:2]">
        {section.fields.map((field) => (
          <div key={field.key}>
            <TextareaField
              label={field.label}
              value={field.value}
              onValueChange={(value) => onFieldChange(field.key, value)}
              size="sm"
              showCounter
              controlClassName="leading-[1.5]"
              maxLength={field.max}
              rows={field.rows}
            />
            {/* Mirrors the controlled value into the save form's FormData. The
                content <form> lives in content-editor; this hidden input is
                associated with it via the shared form id. */}
            <input type="hidden" form="content-form" name={field.key} value={field.value} />
          </div>
        ))}
        {section.photo && (
          <PhotoUpload
            target={section.photo.target}
            url={section.photo.url}
            label={section.photo.label}
          />
        )}
      </div>
      <p className="mt-[20px] text-[13px] leading-[1.5] text-faint">
        Character limits keep the layout from breaking on phones. Need a new
        section or a layout change? That one goes to your developer.
      </p>
    </section>
  );
}
