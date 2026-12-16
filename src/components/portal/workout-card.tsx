"use client";

import { Toggle } from "@ui-sdk/react/toggle";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { MonoLabel } from "@/components/ui/mono-label";
import type { PortalToday } from "@/data/types";

export function WorkoutCard({ workout }: { workout: PortalToday["workout"] }) {
  const [done, setDone] = useState(() =>
    workout.exercises.map((exercise) =>
      Array.from({ length: exercise.sets }, (_, set) => set < exercise.done),
    ),
  );
  const sets = done.flat();
  const doneCount = sets.filter(Boolean).length;

  function setPressed(exercise: number, set: number, pressed: boolean) {
    setDone((current) =>
      current.map((row, index) =>
        index === exercise ? row.with(set, pressed) : row,
      ),
    );
  }

  return (
    <Card variant="panel" className="mt-[24px] p-[20px]">
      <div className="flex items-baseline justify-between gap-[8px]">
        <MonoLabel size="sm">{workout.label}</MonoLabel>
        <MonoLabel size="sm" tone="accent" aria-live="polite">
          {doneCount} / {sets.length} sets
        </MonoLabel>
      </div>
      <h1 className="mt-[10px] mb-[14px] type-display text-[38px] font-extrabold">
        {workout.title}
      </h1>
      <div aria-hidden="true" className="h-[4px] overflow-hidden bg-line">
        <div
          className="bar h-full bg-accent"
          style={{ transform: `scaleX(${doneCount / sets.length})` }}
        />
      </div>

      {workout.exercises.map((exercise, exerciseIndex) => (
        <div
          key={exercise.name}
          role="group"
          aria-label={exercise.name}
          className="border-b border-line py-[16px]"
        >
          <div className="flex items-baseline justify-between gap-[8px]">
            <span className="text-[16px] font-bold">{exercise.name}</span>
            <MonoLabel size="sm">{exercise.target}</MonoLabel>
          </div>
          <div className="mt-[4px] text-[13px] text-faint">{exercise.cue}</div>
          <div className="mt-[12px] flex flex-wrap gap-[6px]">
            {done[exerciseIndex].map((pressed, set) => (
              <Toggle
                key={set}
                pressed={pressed}
                onPressedChange={(next) => setPressed(exerciseIndex, set, next)}
                aria-label={`${exercise.name} set ${set + 1}`}
                className="press h-[44px] min-w-[56px] rounded-[2px] border border-line-strong bg-bg text-[14px] font-bold [--press-scale:0.95] [--press-time:140ms] data-pressed:border-accent data-pressed:bg-accent data-pressed:text-bg"
              >
                {pressed ? "✓" : exercise.reps}
              </Toggle>
            ))}
          </div>
        </div>
      ))}
    </Card>
  );
}
