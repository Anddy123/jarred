import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { MonoLabel } from "@/components/ui/mono-label";
import type { Service } from "@/data/types";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StaggerItem, StepHeading } from "./step-motion";

export function ServiceStep({
  animated,
  services,
  selected,
  onSelect,
}: {
  animated: boolean;
  services: Service[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      <StepHeading
        animated={animated}
        title="What are we booking?"
        intro="New here? Start with an assessment — it sets up your plan."
      />
      <ToggleGroup
        aria-label="Service"
        orientation="vertical"
        deselectable={false}
        value={[selected]}
        onValueChange={([id]) => onSelect(id)}
        className={cn(
          "flex flex-col gap-[12px]",
          !animated && "stagger [--rise:12px]",
        )}
      >
        {services.map((service, index) => (
          <StaggerItem key={service.id} animated={animated} index={index}>
            <Toggle
              value={service.id}
              className="press flex w-full flex-wrap items-center justify-between gap-[20px] rounded-[2px] border border-line bg-bg p-[24px] text-left data-pressed:border-accent data-pressed:bg-surface-2"
            >
              <span className="flex min-w-0 flex-col gap-[6px]">
                <span className="flex flex-wrap items-center gap-[10px]">
                  <span className="text-[19px] font-bold">{service.name}</span>
                  <MonoLabel tone="accent">{service.booking.tag}</MonoLabel>
                </span>
                <span className="text-[15px] text-muted">
                  {service.booking.description}
                </span>
              </span>
              <span className="text-right max-[560px]:text-left">
                <span className="block text-[20px] font-bold">
                  {formatPrice(service.priceCents)}
                </span>
                <MonoLabel>{service.booking.unit}</MonoLabel>
              </span>
            </Toggle>
          </StaggerItem>
        ))}
      </ToggleGroup>
    </>
  );
}
