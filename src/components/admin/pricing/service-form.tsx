"use client";

import { Button } from "@/components/ui/button";
import { SelectField, TextareaField, TextField } from "@/components/ui/field";
import { MonoLabel } from "@/components/ui/mono-label";
import type { ServiceType } from "@/data/types";
import { type Draft, wholeNumber } from "./draft";

const DESCRIPTION_MAX = 120;
const NO_BADGE = "none";

const typeOptions: { value: ServiceType; label: string }[] = [
  { value: "single", label: "Single session" },
  { value: "pack", label: "Session pack" },
  { value: "group", label: "Semi-private" },
  { value: "sub", label: "Monthly subscription" },
];

const minuteOptions = ["30", "45", "60", "90"].map((value) => ({
  value,
  label: value,
}));

const badgeOptions = [
  { value: NO_BADGE, label: "None" },
  ...["Most popular", "Best value", "Start here"].map((value) => ({
    value,
    label: value,
  })),
];

interface ServiceFormProps {
  draft: Draft;
  saved: boolean;
  canArchive: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onArchive: () => void;
  onSave: () => void;
}

export function ServiceForm({
  draft,
  saved,
  canArchive,
  onChange,
  onArchive,
  onSave,
}: ServiceFormProps) {
  return (
    <section
      aria-label="Edit service"
      className="box-content min-w-0 flex-[3_1_460px] border border-line bg-surface p-[24px]"
    >
      <div className="mb-[20px] flex items-center justify-between gap-[12px]">
        <h2 className="min-w-0 text-[20px] font-bold wrap-break-word">
          Edit: {draft.name}
        </h2>
        <MonoLabel size="sm" role="status" tone={saved ? "success" : "warning"}>
          {saved ? "Saved · live on site" : "Unsaved changes"}
        </MonoLabel>
      </div>

      <div className="grid grid-cols-2 gap-[16px]">
        <TextField
          size="sm"
          label="Name"
          className="col-span-full"
          value={draft.name}
          onValueChange={(name) => onChange({ name })}
        />
        <SelectField
          size="sm"
          label="Type"
          className="min-w-0"
          value={draft.type}
          options={typeOptions}
          onValueChange={(type) => onChange({ type: type as ServiceType })}
        />
        <TextField
          size="sm"
          label="Price (USD)"
          type="number"
          min={0}
          step={1}
          value={draft.price}
          onValueChange={(value) => onChange({ price: wholeNumber(value) })}
        />
        <TextField
          size="sm"
          label="Sessions included"
          type="number"
          min={1}
          value={draft.sessions}
          onValueChange={(value) => onChange({ sessions: wholeNumber(value) })}
        />
        <SelectField
          size="sm"
          label="Session length (min)"
          className="min-w-0"
          value={draft.minutes}
          options={minuteOptions}
          onValueChange={(minutes) => onChange({ minutes })}
        />
        <TextField
          size="sm"
          label="Pack expires after (days)"
          type="number"
          min={0}
          value={draft.expiryDays}
          onValueChange={(value) =>
            onChange({ expiryDays: wholeNumber(value) })
          }
        />
        <SelectField
          size="sm"
          label="Badge on site"
          className="min-w-0"
          value={draft.badge || NO_BADGE}
          options={badgeOptions}
          onValueChange={(badge) =>
            onChange({ badge: badge === NO_BADGE ? "" : badge })
          }
        />
        <TextareaField
          size="sm"
          label={`Short description · ${draft.description.length}/${DESCRIPTION_MAX}`}
          className="col-span-full"
          rows={2}
          maxLength={DESCRIPTION_MAX}
          value={draft.description}
          onValueChange={(description) => onChange({ description })}
        />
      </div>

      <div className="mt-[24px] flex flex-wrap justify-between gap-[12px] border-t border-line pt-[20px]">
        <Button
          variant="secondary"
          className="px-[18px] text-muted"
          disabled={!canArchive}
          onClick={onArchive}
        >
          Archive
        </Button>
        <Button className="px-[24px]" onClick={onSave}>
          Save &amp; publish
        </Button>
      </div>
    </section>
  );
}
