import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  rowToSiteContent,
  rowToTestimonial,
  SITE_CONTENT_ID,
  toSiteContentRow,
} from "@/db/mappers";
import { applyContentEdits, type ContentEdits } from "./content-input";

// Write seam for the admin content editor. Mirrors the read seam in
// queries.ts: callers pass already-validated edits (parseContentInput) and
// these functions persist them with the service-role DB connection. Kept
// server-only; the server action is the only caller.

async function readCurrent() {
  const db = getDb();
  const [siteRow] = await db
    .select()
    .from(schema.siteContent)
    .limit(1);
  if (!siteRow) throw new Error("site_content has not been seeded");

  const [testimonialRow] = await db
    .select()
    .from(schema.testimonials)
    .orderBy(asc(schema.testimonials.sort))
    .limit(1);
  if (!testimonialRow) throw new Error("testimonials have not been seeded");

  return {
    siteRow,
    testimonialRow,
    content: rowToSiteContent(siteRow),
    testimonial: rowToTestimonial(testimonialRow),
  };
}

export async function saveContent(edits: ContentEdits): Promise<void> {
  const db = getDb();
  const { siteRow, testimonialRow, content, testimonial } = await readCurrent();
  const next = applyContentEdits(content, testimonial, edits);

  // Preserve the row id and photo URLs the edits don't touch.
  const nextSiteRow = {
    ...toSiteContentRow(next.content),
    id: siteRow.id,
    published: siteRow.published,
  };

  await db.transaction(async (tx) => {
    await tx
      .update(schema.siteContent)
      .set(nextSiteRow)
      .where(eq(schema.siteContent.id, siteRow.id));

    await tx
      .update(schema.testimonials)
      .set({
        result: next.testimonial.result,
        quote: next.testimonial.quote,
        attribution: next.testimonial.attribution,
      })
      .where(eq(schema.testimonials.id, testimonialRow.id));
  });
}

export type PhotoTarget =
  | { slot: "hero" }
  | { slot: "coach" }
  | { slot: "testimonial"; testimonialId: string };

export async function setSitePhotoUrl(
  target: PhotoTarget,
  url: string,
): Promise<void> {
  const db = getDb();

  if (target.slot === "testimonial") {
    await db
      .update(schema.testimonials)
      .set({ photoUrl: url })
      .where(eq(schema.testimonials.id, target.testimonialId));
    return;
  }

  const { siteRow, content } = await readCurrent();
  const hero =
    target.slot === "hero" ? { ...content.hero, photoUrl: url } : content.hero;
  const coach =
    target.slot === "coach" ? { ...content.coach, photoUrl: url } : content.coach;

  await db
    .update(schema.siteContent)
    .set({ hero, coach })
    .where(eq(schema.siteContent.id, siteRow.id));
}

export { SITE_CONTENT_ID };
