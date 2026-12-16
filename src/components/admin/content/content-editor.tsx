"use client";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useState } from "react";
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
  const [published, setPublished] = useState(true);

  function updateField(sectionName: string, label: string, value: string) {
    setSections((current) =>
      current.map((section) =>
        section.name === sectionName
          ? {
              ...section,
              fields: section.fields.map((field) =>
                field.label === label ? { ...field, value } : field,
              ),
            }
          : section,
      ),
    );
    setPublished(false);
  }

  return (
    <>
      <AdminHeader kicker="Website" title="Site content">
        <div className="flex flex-wrap items-center gap-[12px]">
          <MonoLabel
            size="sm"
            role="status"
            tone={published ? "success" : "warning"}
          >
            {published ? "Live" : "Draft · not published"}
          </MonoLabel>
          <Button className="px-[24px]" onClick={() => setPublished(true)}>
            Publish changes
          </Button>
        </div>
      </AdminHeader>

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
            className="flex flex-wrap items-start gap-[24px]"
          >
            <SectionFields
              section={section}
              onFieldChange={(label, value) =>
                updateField(section.name, label, value)
              }
            />
            <PhonePreview section={section} />
          </TabsPanel>
        ))}
      </Tabs>
    </>
  );
}
