"use client";

import {
  Field as FieldRoot,
  FieldError,
  FieldLabel,
} from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Textarea } from "@ui-sdk/react/textarea";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Size = "md" | "sm";

const controlSizes: Record<Size, string> = {
  md: "p-[14px] text-[16px]",
  sm: "p-[12px] text-[15px]",
};

interface FieldShellProps {
  label: string;
  size?: Size;
  counter?: { count: number; max: number };
  className?: string;
  children: ReactNode;
}

function FieldShell({
  label,
  size = "md",
  counter,
  className,
  children,
}: FieldShellProps) {
  const type = size === "sm" ? "type-label-sm" : "type-label";

  return (
    <FieldRoot className={cn("flex flex-col gap-[8px]", className)}>
      <span className="flex justify-between gap-[12px]">
        <FieldLabel className={cn(type, "text-muted")}>{label}</FieldLabel>
        {counter && (
          <span
            className={cn(
              type,
              "whitespace-nowrap",
              counter.count > counter.max * 0.9
                ? "text-warning"
                : "text-disabled",
            )}
          >
            {counter.count} / {counter.max}
          </span>
        )}
      </span>
      {children}
      <FieldError className="text-[14px] text-warning" />
    </FieldRoot>
  );
}

interface TextControlProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  size?: Size;
  showCounter?: boolean;
  className?: string;
}

export function TextField({
  label,
  value,
  onValueChange,
  size = "md",
  showCounter,
  className,
  ...props
}: TextControlProps &
  Omit<ComponentProps<typeof Input>, keyof TextControlProps>) {
  return (
    <FieldShell
      label={label}
      size={size}
      className={className}
      counter={
        showCounter && props.maxLength
          ? { count: value.length, max: props.maxLength }
          : undefined
      }
    >
      <Input
        value={value}
        onValueChange={(next) => onValueChange(String(next))}
        className={cn("control", controlSizes[size])}
        {...props}
      />
    </FieldShell>
  );
}

export function TextareaField({
  label,
  value,
  onValueChange,
  size = "md",
  showCounter,
  className,
  controlClassName,
  ...props
}: TextControlProps & { controlClassName?: string } & Omit<
    ComponentProps<typeof Textarea>,
    keyof TextControlProps
  >) {
  return (
    <FieldShell
      label={label}
      size={size}
      className={className}
      counter={
        showCounter && props.maxLength
          ? { count: value.length, max: props.maxLength }
          : undefined
      }
    >
      <Textarea
        value={value}
        onValueChange={(next) => onValueChange(String(next))}
        className={cn("control resize-y", controlSizes[size], controlClassName)}
        {...props}
      />
    </FieldShell>
  );
}

export interface Option {
  value: string;
  label: string;
}

interface SelectFieldProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: Option[];
  size?: Size;
  /** "row" puts the label beside the control, as in booking rules. */
  layout?: "stack" | "row";
  className?: string;
}

export function SelectField({
  label,
  value,
  onValueChange,
  options,
  size = "md",
  layout = "stack",
  className,
}: SelectFieldProps) {
  const select = (
    <Select
      items={options}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next);
      }}
    >
      <SelectTrigger
        className={cn(
          "flex control items-center justify-between gap-[12px] text-left",
          controlSizes[size],
          layout === "row" &&
            "relative w-auto px-[12px] py-[10px] after:absolute after:inset-x-0 after:-inset-y-[4px]",
        )}
      >
        <SelectValue />
        <svg
          aria-hidden="true"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="flex-none"
        >
          <path d="M5 9l7 7 7-7" />
        </svg>
      </SelectTrigger>
      <SelectContent className="select-popup max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-[2px] border border-line-strong bg-surface p-[4px] text-text">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="cursor-pointer px-[10px] py-[12px] text-[15px] outline-none data-highlighted:bg-surface-2 data-selected:text-accent"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  if (layout === "row") {
    return (
      <FieldRoot
        className={cn(
          "flex items-center justify-between gap-[12px] text-[15px]",
          className,
        )}
      >
        <FieldLabel>{label}</FieldLabel>
        {select}
      </FieldRoot>
    );
  }

  return (
    <FieldShell label={label} size={size} className={className}>
      {select}
    </FieldShell>
  );
}
