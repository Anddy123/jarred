import {
  Checkbox as CheckboxRoot,
  CheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import type { ComponentProps } from "react";

// The ::after grows the tap area to 46px without changing the 20px box.
export function Checkbox(
  props: Omit<ComponentProps<typeof CheckboxRoot>, "children" | "className">,
) {
  return (
    <CheckboxRoot
      className="relative flex size-[20px] flex-none items-center justify-center rounded-[2px] border border-line-strong bg-bg after:absolute after:-inset-[13px] data-checked:border-accent data-checked:bg-accent"
      {...props}
    >
      <CheckboxIndicator aria-hidden="true">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#0d0d0b"
          strokeWidth="4"
        >
          <path d="M5 12l5 5L20 7" />
        </svg>
      </CheckboxIndicator>
    </CheckboxRoot>
  );
}
