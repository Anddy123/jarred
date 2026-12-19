"use client";

import { useState, useTransition } from "react";
import { saveAvailability } from "@/app/admin/availability/actions";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { MonoLabel } from "@/components/ui/mono-label";
import type { Availability, DayHours } from "@/data/types";
import { DayRow } from "./day-row";
import { TimeOff } from "./time-off";

interface AvailabilityEditorProps {
  initialDays: DayHours[];
  initialRules: Availability["rules"];
  initialTimeOff: Availability["timeOff"];
}

export function AvailabilityEditor({
  initialDays,
  initialRules,
  initialTimeOff,
}: AvailabilityEditorProps) {
  const [days, setDays] = useState(initialDays);
  const [rules, setRules] = useState(initialRules);
  const [timeOff, setTimeOff] = useState(initialTimeOff);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function markDirty() {
    setSaved(false);
    setError(null);
  }

  function updateDay(next: DayHours) {
    setDays((current) =>
      current.map((day) => (day.name === next.name ? next : day)),
    );
    markDirty();
  }

  function updateRule(label: string, value: string) {
    setRules((current) =>
      current.map((rule) => (rule.label === label ? { ...rule, value } : rule)),
    );
    markDirty();
  }

  function updateTimeOff(next: Availability["timeOff"]) {
    setTimeOff(next);
    markDirty();
  }

  function save() {
    startTransition(async () => {
      const result = await saveAvailability({ days, rules, timeOff });
      if (result.ok) {
        setSaved(true);
        setError(null);
      } else {
        setError(result.error ?? "Could not save availability.");
      }
    });
  }

  const status = error
    ? error
    : saved
      ? "Saved · clients see these times"
      : "Unsaved changes";

  return (
    <>
      <div className="mt-[28px] flex flex-wrap items-start gap-[24px]">
        <section
          aria-label="Weekly hours"
          className="min-w-0 flex-[3_1_520px] border border-line"
        >
          <div className="flex items-baseline justify-between gap-[12px] border-b border-line px-[24px] py-[20px]">
            <h2 className="text-[20px] font-bold">Weekly hours</h2>
            <MonoLabel size="sm">Arizona time · MST</MonoLabel>
          </div>
          {days.map((day) => (
            <DayRow key={day.name} day={day} onChange={updateDay} />
          ))}
        </section>

        <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-[24px]">
          <section
            aria-label="Booking rules"
            className="flex flex-col gap-[16px] border border-line bg-surface p-[24px]"
          >
            <h2 className="text-[20px] font-bold">Booking rules</h2>
            {rules.map((rule) => (
              <SelectField
                key={rule.label}
                layout="row"
                size="sm"
                label={rule.label}
                value={rule.value}
                onValueChange={(value) => updateRule(rule.label, value)}
                options={rule.options.map((option) => ({
                  value: option,
                  label: option,
                }))}
              />
            ))}
          </section>
          <TimeOff entries={timeOff} onChange={updateTimeOff} />
        </div>
      </div>

      <div className="mt-[28px] flex flex-wrap items-center justify-end gap-[12px]">
        <MonoLabel
          size="sm"
          role="status"
          tone={error ? "warning" : saved ? "success" : "warning"}
        >
          {status}
        </MonoLabel>
        <Button
          className="px-[24px]"
          onClick={save}
          disabled={pending}
          aria-busy={pending}
        >
          {pending ? "Saving…" : "Save availability"}
        </Button>
      </div>
    </>
  );
}
