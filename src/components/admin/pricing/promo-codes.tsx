"use client";

import { useState, useTransition } from "react";
import { deactivatePromoCodeAction } from "@/app/admin/pricing/actions";
import { Button } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import { TIME_ZONE } from "@/data/time-zone";
import type { PromoCode, PromoStatus } from "@/data/types";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ConfirmButton } from "./confirm-button";
import { cellClass, DataTable } from "./data-table";
import { PromoForm } from "./promo-form";

const columns = [
  { label: "Code", width: "24%" },
  { label: "Discount", width: "18%" },
  { label: "Uses", width: "14%" },
  { label: "Expires", width: "18%" },
  { label: "Status", width: "26%" },
];

const statusLabels: Record<PromoStatus, string> = {
  active: "Active",
  expired: "Expired",
  "used-up": "Used up",
  off: "Off",
  unfinished: "Unfinished",
  unknown: "Unknown",
};

const dates = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  dateStyle: "medium",
});

function discountOf({ percentOff, amountOffCents }: PromoCode) {
  if (percentOff !== null) return `${percentOff}% off`;
  return amountOffCents === null ? "—" : `${formatPrice(amountOffCents)} off`;
}

export function PromoCodes({
  codes,
  stripeReachable,
}: {
  codes: PromoCode[];
  stripeReachable: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  const [busy, startTransition] = useTransition();

  function switchOff({ id, code }: PromoCode) {
    setNotice(undefined);
    startTransition(async () => {
      const result = await deactivatePromoCodeAction(id).catch(() => ({
        ok: false as const,
        error: "Could not reach the server. The code may still work.",
      }));
      setNotice(
        result.ok
          ? { ok: true, text: `${code} is off.` }
          : { ok: false, text: result.error },
      );
    });
  }

  return (
    <section aria-label="Promo codes">
      <div className="mt-[40px] mb-[14px] flex items-center justify-between gap-[12px]">
        <h2 className="text-[20px] font-bold">Promo codes</h2>
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={adding}
          onClick={() => setAdding(!adding)}
        >
          {adding ? "Cancel" : "+ New code"}
        </Button>
      </div>

      {adding && (
        <PromoForm
          onCreated={(code) => {
            setAdding(false);
            setNotice({ ok: true, text: `${code} works at checkout now.` });
          }}
        />
      )}
      <p
        role="status"
        className={cn(
          "mb-[14px] text-[15px] empty:hidden",
          notice?.ok ? "text-success" : "text-warning",
        )}
      >
        {notice?.text}
      </p>
      {!stripeReachable && (
        <p className="mb-[14px] text-[15px] text-warning">
          Stripe can&apos;t be reached, so uses and status may be missing.
          Reload to try again.
        </p>
      )}

      <DataTable label="Promo codes" columns={columns}>
        {codes.map((promo) => {
          const working = promo.status === "active";
          const canSwitchOff =
            working ||
            promo.status === "unknown" ||
            promo.status === "unfinished";
          return (
            <tr key={promo.id} className="group/row">
              <th
                scope="row"
                className={cn(cellClass, "font-mono font-semibold break-all")}
              >
                {promo.code}
              </th>
              <td className={cellClass}>{discountOf(promo)}</td>
              <td className={cn(cellClass, "text-muted")}>
                {promo.uses ?? "—"} / {promo.maxRedemptions ?? "∞"}
              </td>
              <td className={cn(cellClass, "text-muted")}>
                {promo.expiresAt
                  ? dates.format(new Date(promo.expiresAt))
                  : "Never"}
              </td>
              <td className={cellClass}>
                <div className="flex flex-wrap items-center justify-between gap-[8px]">
                  <MonoLabel size="sm" tone={working ? "success" : "muted"}>
                    {statusLabels[promo.status]}
                  </MonoLabel>
                  {canSwitchOff && (
                    <ConfirmButton
                      size="sm"
                      className="font-normal text-muted"
                      confirmLabel="Switch off?"
                      disabled={busy}
                      onConfirm={() => switchOff(promo)}
                    >
                      Deactivate
                      <span className="sr-only"> {promo.code}</span>
                    </ConfirmButton>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
        {codes.length === 0 && (
          <tr className="group/row">
            <td
              colSpan={columns.length}
              className={cn(cellClass, "text-muted")}
            >
              No codes yet.
            </td>
          </tr>
        )}
      </DataTable>
    </section>
  );
}
