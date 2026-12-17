"use client";

import { Button } from "@/components/ui/button";
import { AVAILABILITY_LIMITS } from "@/data/availability-write";
import type { Availability } from "@/data/types";

interface TimeOffProps {
  entries: Availability["timeOff"];
  onChange: (entries: Availability["timeOff"]) => void;
}

export function TimeOff({ entries, onChange }: TimeOffProps) {
  function update(
    index: number,
    patch: Partial<Availability["timeOff"][number]>,
  ) {
    onChange(
      entries.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)),
    );
  }

  function remove(index: number) {
    onChange(entries.filter((_, i) => i !== index));
  }

  return (
    <section aria-label="Time off" className="border border-line p-[24px]">
      <div className="mb-[12px] flex items-center justify-between gap-[12px]">
        <h2 className="text-[20px] font-bold">Time off</h2>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onChange([...entries, { dates: "", reason: "" }])}
        >
          + Block dates
        </Button>
      </div>
      <ul>
        {entries.map((entry, index) => (
          <li
            key={index}
            className="flex flex-wrap items-center gap-[10px] border-b border-line py-[14px] text-[15px] last:border-b-0"
          >
            <input
              type="text"
              value={entry.dates}
              onChange={(event) => update(index, { dates: event.target.value })}
              placeholder="Dec 24 – Dec 26"
              aria-label={`Time off dates ${index + 1}`}
              className="control w-auto flex-[1_1_140px] px-[12px] py-[8px] text-[15px]"
            />
            <input
              type="text"
              value={entry.reason}
              onChange={(event) =>
                update(index, { reason: event.target.value })
              }
              placeholder="Reason"
              maxLength={AVAILABILITY_LIMITS.reason}
              aria-label={`Time off reason ${index + 1}`}
              className="control w-auto flex-[1_1_120px] px-[12px] py-[8px] text-[15px] text-muted"
            />
            <Button
              variant="secondary"
              size="sm"
              className="font-normal text-muted"
              aria-label={`Remove time off ${index + 1}`}
              onClick={() => remove(index)}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <p className="mt-[12px] text-[13px] leading-[1.5] text-faint">
        Clients with sessions on blocked dates get an email asking them to pick
        a new time.
      </p>
    </section>
  );
}
