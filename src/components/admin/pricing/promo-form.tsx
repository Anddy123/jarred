"use client";

import { type FormEvent, useState, useTransition } from "react";
import { createPromoCodeAction } from "@/app/admin/pricing/actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { PROMO_LIMITS } from "@/data/promos/input";
import { dollarsToCents } from "@/lib/format";
import { wholeNumber } from "./draft";

const kinds = [
  { value: "percent", label: "Percent off" },
  { value: "amount", label: "Amount off" },
];

export function PromoForm({
  onCreated,
}: {
  onCreated: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  const [kind, setKind] = useState("percent");
  const [value, setValue] = useState("");
  const [uses, setUses] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    startTransition(async () => {
      const result = await createPromoCodeAction({
        code,
        percentOff: kind === "percent" ? Number(value) : null,
        amountOffCents: kind === "amount" ? dollarsToCents(value) : null,
        maxRedemptions: uses ? Number(uses) : null,
        expiresOn: expiresOn || null,
      }).catch(() => ({
        ok: false as const,
        error:
          "Could not reach the server. Reload to check whether the code was made.",
      }));
      if (result.ok) onCreated(code.trim().toUpperCase());
      else setError(result.error);
    });
  }

  return (
    <form
      aria-label="New promo code"
      onSubmit={submit}
      className="mb-[14px] border border-line bg-surface p-[24px]"
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-[16px]">
        <TextField
          size="sm"
          label="Code"
          autoFocus
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={PROMO_LIMITS.code}
          value={code}
          onValueChange={(next) => setCode(next.toUpperCase())}
        />
        <SelectField
          size="sm"
          label="Discount type"
          className="min-w-0"
          value={kind}
          options={kinds}
          onValueChange={setKind}
        />
        <TextField
          size="sm"
          label={kind === "percent" ? "Percent (%)" : "Amount (USD)"}
          type="number"
          required
          min={1}
          max={kind === "percent" ? 100 : undefined}
          step={1}
          value={value}
          onValueChange={(next) => setValue(wholeNumber(next))}
        />
        <TextField
          size="sm"
          label="Max uses (optional)"
          type="number"
          min={1}
          step={1}
          value={uses}
          onValueChange={(next) => setUses(wholeNumber(next))}
        />
        <TextField
          size="sm"
          label="Last day (optional)"
          type="date"
          value={expiresOn}
          onValueChange={setExpiresOn}
        />
      </div>
      <p className="mt-[16px] text-[13px] leading-[1.5] text-faint">
        Clients enter the code on the payment page. It works for every service;
        on a subscription it discounts the first month only.
      </p>
      <p
        role="alert"
        className="mt-[16px] text-[15px] text-warning empty:hidden"
      >
        {error}
      </p>
      <div className="mt-[20px] flex justify-end border-t border-line pt-[20px]">
        <Button
          type="submit"
          className="px-[24px]"
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? "Creating…" : "Create code"}
        </Button>
      </div>
    </form>
  );
}
