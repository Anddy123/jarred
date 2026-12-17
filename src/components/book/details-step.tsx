import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Card } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/field";
import { MonoLabel } from "@/components/ui/mono-label";
import { CONTACT_LIMITS, GOALS } from "@/data/booking/input";
import { StaggerItem, StepHeading } from "./step-motion";

export const goals: readonly string[] = GOALS;

export interface BookingDetails {
  name: string;
  email: string;
  phone: string;
  goal: string;
  notes: string;
  agreed: boolean;
}

export function DetailsStep({
  formId,
  details,
  cancellationHours,
  onChange,
  onSubmit,
}: {
  formId: string;
  details: BookingDetails;
  cancellationHours: number;
  onChange: (patch: Partial<BookingDetails>) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      id={formId}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <StepHeading
        animated
        title="Your details"
        intro="We'll create your client login with this email."
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-[16px]">
        <StaggerItem animated index={0}>
          <TextField
            label="Full name"
            name="name"
            maxLength={CONTACT_LIMITS.name}
            autoComplete="name"
            placeholder="Jordan Smith"
            required
            value={details.name}
            onValueChange={(name) => onChange({ name })}
          />
        </StaggerItem>
        <StaggerItem animated index={1}>
          <TextField
            label="Email"
            name="email"
            maxLength={CONTACT_LIMITS.email}
            type="email"
            autoComplete="email"
            placeholder="you@email.com"
            required
            value={details.email}
            onValueChange={(email) => onChange({ email })}
          />
        </StaggerItem>
        <StaggerItem animated index={2}>
          <TextField
            label="Phone"
            name="phone"
            maxLength={CONTACT_LIMITS.phone}
            type="tel"
            autoComplete="tel"
            placeholder="(602) 555-0100"
            required
            value={details.phone}
            onValueChange={(phone) => onChange({ phone })}
          />
        </StaggerItem>
        <StaggerItem animated index={3}>
          <SelectField
            label="Main goal"
            value={details.goal}
            onValueChange={(goal) => onChange({ goal })}
            options={goals.map((goal) => ({ value: goal, label: goal }))}
          />
        </StaggerItem>
      </div>
      <TextField
        label="Injuries or anything I should know (optional)"
        name="notes"
        maxLength={CONTACT_LIMITS.notes}
        placeholder="e.g. old knee injury, desk job"
        className="mt-[16px]"
        value={details.notes}
        onValueChange={(notes) => onChange({ notes })}
      />

      <Card variant="panel" className="mt-[40px] p-[28px]">
        <div className="mb-[20px] flex flex-wrap items-center justify-between gap-[12px]">
          <span className="text-[19px] font-bold">Payment</span>
          <MonoLabel className="flex items-center gap-[8px]">
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="4" y="11" width="16" height="10" rx="1" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            Secured by Stripe
          </MonoLabel>
        </div>
        <p className="text-[15px] leading-[1.5] text-text-2">
          You&apos;ll enter your card on Stripe&apos;s secure page.
        </p>
        <Field className="mt-[20px]">
          <div className="flex items-start gap-[12px]">
            <Checkbox
              name="agreed"
              required
              checked={details.agreed}
              onCheckedChange={(checked) =>
                onChange({ agreed: checked === true })
              }
              className="relative flex size-[20px] flex-none items-center justify-center rounded-[2px] border border-line-strong bg-bg after:absolute after:-inset-[13px] data-checked:border-accent data-checked:bg-accent"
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
            </Checkbox>
            <FieldLabel className="text-[14px] leading-[1.5] text-text-2">
              I agree to the {cancellationHours}-hour cancellation policy and
              liability waiver.
            </FieldLabel>
          </div>
          <FieldError className="mt-[8px] text-[14px] text-warning" />
        </Field>
      </Card>
    </form>
  );
}
