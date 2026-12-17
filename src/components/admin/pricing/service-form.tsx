"use client";

import { Button } from "@/components/ui/button";
import { SelectField, TextareaField, TextField } from "@/components/ui/field";
import { MonoLabel } from "@/components/ui/mono-label";
import type { ServiceType } from "@/data/types";
import {
  SERVICE_BADGES,
  SERVICE_LIMITS,
  SESSION_MINUTES,
} from "@/data/service-input";
import { ConfirmButton } from "./confirm-button";
import { changeType, type Draft, wholeNumber } from "./draft";

const NO_BADGE = "none";

const typeOptions: { value: ServiceType; label: string }[] = [
  { value: "single", label: "Single session" },
  { value: "pack", label: "Session pack" },
  { value: "group", label: "Semi-private" },
  { value: "sub", label: "Monthly subscription" },
];

const minuteOptions = SESSION_MINUTES.map((minutes) => ({
  value: String(minutes),
  label: String(minutes),
}));

const badgeOptions = [
  { value: NO_BADGE, label: "None" },
  ...SERVICE_BADGES.map((value) => ({ value, label: value })),
];

interface ServiceFormProps {
  draft: Draft;
  saved: boolean;
  /** Waiting for the server to save or archive. */
  busy: boolean;
  error: string | null;
  onChange: (patch: Partial<Draft>) => void;
  onArchive: () => void;
  onSave: () => void;
}

export function ServiceForm({
  draft,
  saved,
  busy,
  error,
  onChange,
  onArchive,
  onSave,
}: ServiceFormProps) {
  const status = busy
    ? "Saving…"
    : !saved
      ? "Unsaved changes"
      : draft.live
        ? "Saved · live on site"
        : "Saved · hidden from site";
  const fixedSessions = draft.type === "single" || draft.type === "sub";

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
          {status}
        </MonoLabel>
      </div>

      <div className="grid grid-cols-2 gap-[16px]">
        <TextField
          size="sm"
          label="Name"
          className="col-span-full"
          maxLength={SERVICE_LIMITS.name}
          value={draft.name}
          onValueChange={(name) => onChange({ name })}
        />
        <SelectField
          size="sm"
          label="Type"
          className="min-w-0"
          value={draft.type}
          options={typeOptions}
          onValueChange={(type) =>
            onChange(changeType(draft, type as ServiceType))
          }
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
          min={fixedSessions ? undefined : 2}
          disabled={fixedSessions}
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
          label={`Short description · ${draft.description.length}/${SERVICE_LIMITS.description}`}
          className="col-span-full"
          rows={2}
          maxLength={SERVICE_LIMITS.description}
          value={draft.description}
          onValueChange={(description) => onChange({ description })}
        />
      </div>

      <p
        role="alert"
        className="mt-[20px] text-[15px] text-warning empty:hidden"
      >
        {error}
      </p>

      <div className="mt-[24px] flex flex-wrap justify-between gap-[12px] border-t border-line pt-[20px]">
        <ConfirmButton
          key={draft.id}
          className="px-[18px] text-muted"
          confirmLabel="Archive for good?"
          disabled={busy}
          onConfirm={onArchive}
        >
          Archive
        </ConfirmButton>
        <Button
          className="px-[24px]"
          disabled={busy || saved}
          aria-busy={busy}
          onClick={onSave}
        >
          Save &amp; publish
        </Button>
      </div>
    </section>
  );
}
