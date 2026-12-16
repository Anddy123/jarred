"use client";

import { useState } from "react";
import { AdminHeader } from "@/components/admin/admin-shell";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import type { Service } from "@/data/types";
import { cn } from "@/lib/utils";
import { cellClass, DataTable } from "./data-table";
import { describe, type Draft, newDraft, toDraft } from "./draft";
import { ServiceForm } from "./service-form";
import { ServicePreview } from "./service-preview";

const columns = [
  { label: "Service", width: "38%" },
  { label: "Type", width: "18%" },
  { label: "Price", width: "16%" },
  { label: "Sold (30d)", width: "14%" },
  { label: "On site", width: "14%" },
];

// Edits live on screen only until the database exists.
export function PricingEditor({ services }: { services: Service[] }) {
  const [drafts, setDrafts] = useState(() => services.map(toDraft));
  const [selectedId, setSelectedId] = useState(
    () =>
      (services.find((service) => service.type === "pack") ?? services[0])?.id,
  );
  const [saved, setSaved] = useState(true);
  const [added, setAdded] = useState(0);

  const current = drafts.find((draft) => draft.id === selectedId) ?? drafts[0];

  function update(id: string, patch: Partial<Draft>) {
    setDrafts((all) =>
      all.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)),
    );
  }

  function addService() {
    const draft = newDraft(`new-${added + 1}`);
    setAdded(added + 1);
    setDrafts([...drafts, draft]);
    setSelectedId(draft.id);
    setSaved(false);
  }

  function archive(id: string) {
    const index = drafts.findIndex((draft) => draft.id === id);
    const rest = drafts.filter((draft) => draft.id !== id);
    setDrafts(rest);
    setSelectedId(rest[Math.min(index, rest.length - 1)].id);
    setSaved(false);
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
              </td>
              <td className={cn(cellClass, "text-muted")}>{typeLabel}</td>
              <td className={cn(cellClass, "font-semibold")}>{rowPrice}</td>
              <td className={cn(cellClass, "text-muted")}>{draft.sold30d}</td>
              <td className={cellClass}>
                <Toggle
                  aria-label={`${draft.name || "Untitled service"} on site`}
                  pressed={draft.live}
                  onPressedChange={(live) => update(draft.id, { live })}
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
            saved={saved}
            canArchive={drafts.length > 1}
            onChange={(patch) => {
              update(current.id, patch);
              setSaved(false);
            }}
            onArchive={() => archive(current.id)}
            onSave={() => setSaved(true)}
          />
          <ServicePreview draft={current} />
        </div>
      )}
    </>
  );
}
