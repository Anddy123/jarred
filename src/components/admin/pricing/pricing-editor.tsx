"use client";

import { useState, useTransition } from "react";
import {
  archiveServiceAction,
  saveServiceAction,
} from "@/app/admin/pricing/actions";
import { AdminHeader } from "@/components/admin/admin-shell";
import { Button } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import { Toggle } from "@/components/ui/toggle";
import type { Service } from "@/data/types";
import { cn } from "@/lib/utils";
import { cellClass, DataTable } from "./data-table";
import {
  describe,
  type Draft,
  newDraft,
  sameDraft,
  toDraft,
  toInput,
} from "./draft";
import { ServiceForm } from "./service-form";
import { ServicePreview } from "./service-preview";

const columns = [
  { label: "Service", width: "38%" },
  { label: "Type", width: "18%" },
  { label: "Price", width: "16%" },
  { label: "Sold (30d)", width: "14%" },
  { label: "On site", width: "14%" },
];

const OFFLINE = "Could not reach the server. Try again.";

export function PricingEditor({ services }: { services: Service[] }) {
  const [drafts, setDrafts] = useState(() => services.map(toDraft));
  // Each service as the server last confirmed it. New ones aren't in here.
  const [confirmed, setConfirmed] = useState(
    () => new Map(drafts.map((draft) => [draft.id, draft])),
  );
  const [selectedId, setSelectedId] = useState(
    () =>
      (services.find((service) => service.type === "pack") ?? services[0])?.id,
  );
  const [error, setError] = useState<{ id: string; message: string }>();
  const [busy, startTransition] = useTransition();

  const current = drafts.find((draft) => draft.id === selectedId) ?? drafts[0];

  function isSaved(draft: Draft) {
    const known = confirmed.get(draft.id);
    return known !== undefined && sameDraft(known, draft);
  }

  function update(id: string, patch: Partial<Draft>) {
    setDrafts((all) =>
      all.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)),
    );
    setError(undefined);
  }

  function addService() {
    const draft = newDraft(crypto.randomUUID());
    setDrafts([...drafts, draft]);
    setSelectedId(draft.id);
    setError(undefined);
  }

  function save(sent: Draft) {
    setError(undefined);
    startTransition(async () => {
      const result = await saveServiceAction(toInput(sent)).catch(() => ({
        ok: false as const,
        error: OFFLINE,
      }));
      if (!result.ok) {
        setError({ id: sent.id, message: result.error });
        return;
      }
      const stored = toDraft(result.service);
      setConfirmed((all) => new Map(all).set(sent.id, stored));
      // Keep anything typed while the save was on its way.
      setDrafts((all) =>
        all.map((draft) => {
          if (draft.id !== sent.id) return draft;
          return sameDraft(draft, sent) ? stored : { ...draft, isNew: false };
        }),
      );
    });
  }

  function archive(draft: Draft) {
    setError(undefined);
    startTransition(async () => {
      if (!draft.isNew) {
        const result = await archiveServiceAction(draft.id).catch(() => ({
          ok: false as const,
          error: OFFLINE,
        }));
        if (!result.ok) {
          setError({ id: draft.id, message: result.error });
          return;
        }
      }
      const index = drafts.findIndex(({ id }) => id === draft.id);
      const rest = drafts.filter(({ id }) => id !== draft.id);
      setDrafts((all) => all.filter(({ id }) => id !== draft.id));
      setSelectedId(rest[Math.min(index, rest.length - 1)]?.id);
    });
  }

  return (
    <>
      <AdminHeader kicker="Sell" title="Pricing & packages">
        <Button onClick={addService}>+ New service</Button>
      </AdminHeader>
      <p className="mt-[16px] mb-[28px] border border-line px-[14px] py-[12px] text-[14px] leading-[1.5] text-muted">
        Price changes apply to new purchases only. Clients who already bought a
        pack keep what they paid for.
      </p>

      <DataTable label="Services" columns={columns}>
        {drafts.map((draft) => {
          const selected = draft.id === current?.id;
          const { typeLabel, rowPrice } = describe(draft);
          return (
            <tr
              key={draft.id}
              className={cn(
                "group/row transition-[background-color] duration-[180ms] ease-[ease]",
                selected && "bg-surface-2",
              )}
            >
              <td className={cellClass}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedId(draft.id)}
                  className="press relative py-[4px] text-left text-[15px] font-semibold after:absolute after:inset-x-0 after:-inset-y-[10px]"
                >
                  {draft.name || "Untitled service"}
                </button>
                {!isSaved(draft) && (
                  <MonoLabel size="sm" tone="warning" className="ml-[10px]">
                    Unsaved
                  </MonoLabel>
                )}
              </td>
              <td className={cn(cellClass, "text-muted")}>{typeLabel}</td>
              <td className={cn(cellClass, "font-semibold")}>{rowPrice}</td>
              <td className={cn(cellClass, "text-muted")}>{draft.sold30d}</td>
              <td className={cellClass}>
                <Toggle
                  aria-label={`${draft.name || "Untitled service"} on site`}
                  pressed={draft.live}
                  onPressedChange={(live) => {
                    // The form says whether it is saved, so bring it up.
                    setSelectedId(draft.id);
                    update(draft.id, { live });
                  }}
                />
              </td>
            </tr>
          );
        })}
      </DataTable>

      {current && (
        <div className="mt-[28px] flex flex-wrap items-start gap-[24px]">
          <ServiceForm
            draft={current}
            saved={isSaved(current)}
            busy={busy}
            error={error?.id === current.id ? error.message : null}
            onChange={(patch) => update(current.id, patch)}
            onArchive={() => archive(current)}
            onSave={() => save(current)}
          />
          <ServicePreview draft={current} />
        </div>
      )}
    </>
  );
}
