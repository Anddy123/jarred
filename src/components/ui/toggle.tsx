"use client";

import { Toggle as ToggleButton } from "@ui-sdk/react/toggle";

interface ToggleProps {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  "aria-label": string;
}

// The ::after grows the tap area to 44px without changing the 48x28 track.
export function Toggle({ pressed, onPressedChange, ...props }: ToggleProps) {
  return (
    <ToggleButton
      pressed={pressed}
      onPressedChange={(next) => onPressedChange(next)}
      className="press relative h-[28px] w-[48px] flex-none rounded-[14px] bg-line-strong after:absolute after:inset-x-0 after:-inset-y-[8px] data-pressed:bg-accent"
      {...props}
    >
      <span
        aria-hidden="true"
        className={
          "knob absolute top-[3px] left-[3px] size-[22px] rounded-full bg-text " +
          (pressed ? "translate-x-[20px]" : "translate-x-0")
        }
      />
    </ToggleButton>
  );
}
