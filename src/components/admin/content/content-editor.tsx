"use client";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useActionState, useState } from "react";
import {
  type ActionResult,
  saveContentAction,
} from "@/app/admin/content/actions";
import { AdminHeader } from "@/components/admin/admin-shell";
import { Button } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import type { ContentSection } from "@/data/types";
import { PhonePreview } from "./phone-preview";
import { SectionFields } from "./section-fields";

export function ContentEditor({
  initialSections,
}: {
  initialSections: ContentSection[];
}) {
  const [sections, setSections] = useState(initialSections);
  // Number of edits made since the last successful save. Comparing it to the
  // edit count captured at save time tells us if the draft is dirty, without an
  // effect (React's "adjust state during render" pattern).
  const [edits, setEdits] = useState(0);
  // The edit count as of the last clean state (initial load counts as clean).
  const [savedAtEdits, setSavedAtEdits] = useState(0);
  const [state, formAction, pending] = useActionState<
    ActionResult | undefined,
    FormData
  >(saveContentAction, undefined);

  // When a save succeeds, record the current edit count so dirtiness resets
  // (done during render, not in an effect).
  if (state?.ok && savedAtEdits !== edits) {
    setSavedAtEdits(edits);
  }
  const dirty = savedAtEdits !== edits;

  function updateField(sectionName: string, key: string, value: string) {
    setSections((current) =>
      current.map((section) =>
        section.name === sectionName
          ? {
              ...section,
              fields: section.fields.map((field) =>
                field.key === key ? { ...field, value } : field,
              ),
            }
          : section,
      ),
    );
    setEdits((n) => n + 1);
  }

  const status: { tone: "success" | "warning"; text: string } =
    state && !state.ok
      ? { tone: "warning", text: state.message ?? "Could not save" }
      : dirty
        ? { tone: "warning", text: "Draft · not published" }
        : { tone: "success", text: state?.ok ? "Published" : "Live" };

  return (
    <>
      <AdminHeader kicker="Website" title="Site content">
        <div className="flex flex-wrap items-center gap-[12px]">
          <MonoLabel size="sm" role="status" tone={status.tone}>
            {status.text}
          </MonoLabel>
          <Button
            type="submit"
            form="content-form"
            className="px-[24px]"
            disabled={pending}
          >
            {pending ? "Publishing…" : "Publish changes"}
          </Button>
        </div>
      </AdminHeader>

      {/* The save form: hidden inputs rendered by SectionFields (associated via
          form="content-form") carry every field's value, so one Publish saves
          all sections at once. */}
      <form id="content-form" action={formAction} className="hidden" />

      <Tabs defaultValue={sections[0].name}>
        <TabsList
          aria-label="Sections"
          className="mt-[28px] mb-[24px] flex flex-wrap gap-[4px] border-b border-line"
        >
          {sections.map((section) => (
            <TabsTab
              key={section.name}
              value={section.name}
              className="press mb-[-1px] border-b-2 border-transparent px-[16px] py-[14px] text-[15px] font-semibold text-muted data-selected:border-accent data-selected:text-text"
            >
              {section.name}
            </TabsTab>
          ))}
        </TabsList>

        {sections.map((section) => (
          <TabsPanel
            key={section.name}
            value={section.name}
            keepMounted
            className="flex flex-wrap items-start gap-[24px]"
          >
            <SectionFields
              section={section}
              onFieldChange={(key, value) =>
                updateField(section.name, key, value)
              }
            />
            <PhonePreview section={section} />
          </TabsPanel>
        ))}
      </Tabs>
    </>
  );
}
