"use client";

import { type ComponentProps, useState } from "react";
import { Button } from "@/components/ui/button";

/** A button for things that can't be undone: the second press does it. */
export function ConfirmButton({
  confirmLabel,
  onConfirm,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "onBlur" | "variant"> & {
  confirmLabel: string;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);

  return (
    <Button
      {...props}
      variant="secondary"
      onBlur={() => setArmed(false)}
      onClick={() => {
        setArmed(!armed);
        if (armed) onConfirm();
      }}
    >
      <span aria-live="polite">{armed ? confirmLabel : children}</span>
    </Button>
  );
}
