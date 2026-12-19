"use client";

import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import type { DayHours } from "@/data/types";
import { cn } from "@/lib/utils";

interface DayRowProps {
  day: DayHours;
  onChange: (day: DayHours) => void;
}

const timeClass = "control w-auto px-[12px] py-[10px] text-[15px]";

export function DayRow({ day, onChange }: DayRowProps) {
  function setBlock(index: number, patch: Partial<DayHours["blocks"][number]>) {
    onChange({
      ...day,
      blocks: day.blocks.map((block, i) =>
        i === index ? { ...block, ...patch } : block,
      ),
    });
  }

  return (
    <div
      role="group"
      aria-label={`${day.name} hours`}
      className="flex flex-wrap items-center gap-[16px] border-b border-line px-[24px] py-[16px]"
    >
      <div
        className={cn(
          "flex w-[150px] items-center gap-[14px] transition-opacity duration-200 ease-[ease]",
          !day.on && "opacity-60",
        )}
      >
        <Toggle
          pressed={day.on}
          onPressedChange={(on) => onChange({ ...day, on })}
          aria-label={day.name}
        />
        <span className="font-semibold">{day.name}</span>
      </div>
      {day.on ? (
        <>
          <div className="swap-in flex min-w-0 flex-[1_1_300px] flex-col gap-[8px] [animation-duration:260ms] max-sm:order-last">
            {day.blocks.map((block, index) => (
              <div
                key={index}
                className="flex flex-wrap items-center gap-[10px]"
              >
                <input
                  type="time"
                  value={block.from}
                  onChange={(event) =>
                    setBlock(index, { from: event.target.value })
                  }
                  aria-label={`${day.name} start ${index + 1}`}
                  className={timeClass}
                />
                <span className="text-disabled">to</span>
                <input
                  type="time"
                  value={block.to}
                  onChange={(event) =>
                    setBlock(index, { to: event.target.value })
                  }
                  aria-label={`${day.name} end ${index + 1}`}
                  className={timeClass}
                />
              </div>
            ))}
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="font-normal text-muted max-sm:ml-auto"
            aria-label={`+ Hours on ${day.name}`}
            onClick={() =>
              onChange({
                ...day,
                blocks: [...day.blocks, { from: "12:00", to: "13:00" }],
              })
            }
          >
            + Hours
          </Button>
        </>
      ) : (
        <span className="text-[14px] text-disabled">Unavailable</span>
      )}
    </div>
  );
}
