import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import {
  getContentSections,
  getSiteContent,
  getTestimonials,
} from "@/data/queries";
import { parseContentInput } from "@/data/content-input";
import { saveContent, setSitePhotoUrl } from "@/data/mutations";
import { getDb, schema } from "@/db";
import { SITE_CONTENT_ID, toSiteContentRow } from "@/db/mappers";
import * as seed from "@/data/seed";

// Drives the content mutation seam against a freshly-seeded ephemeral DB and
// asserts the read seam (what the public site + admin render from) reflects the
// edits. No internals — only the observable before/after of the read API.

// Reset the two tables this suite mutates back to seed values. Uses only @/
// imports (no scripts/*.ts) so vitest's tsconfig-paths resolver treats this
// file like the other integration suites. Restoring keeps sibling read-only
// suites (queries.int.test.ts) seeing pristine seed data regardless of order.
async function resetContentTables(): Promise<void> {
  const db = getDb();
  await db
    .update(schema.siteContent)
    .set(toSiteContentRow(seed.siteContent))
    .where(eq(schema.siteContent.id, SITE_CONTENT_ID));
  for (const t of seed.testimonials) {
    await db
      .update(schema.testimonials)
      .set({
        result: t.result,
        quote: t.quote,
        attribution: t.attribution,
        photoUrl: t.photoUrl,
      })
      .where(eq(schema.testimonials.id, t.id));
  }
}

const edits = parseContentInput({
  heroHeadline: "New headline",
  heroSubheadline: "A fresh subheadline for the hero.",
  heroCta: "Start today",
  coachName: "Casey Lane",
  coachBio: "Twelve years coaching strength athletes.",
  coachCredentials: "CSCS, Powerlifting",
  resultHeadline: "-30 lbs",
  resultQuote: "Down three sizes and lifting more than ever.",
  resultAttribution: "Alex P. · 8-week pack",
  faqQuestion: "How soon will I see results?",
  faqAnswer: "Most clients notice changes within a month.",
  cancellationPolicy: "Cancel 24h ahead for a full credit.",
  packExpiryNote: "Sessions lapse {days} days after purchase",
  gym: "North Gym, Midtown",
  instagram: "@caseytrains",
});

describe("saveContent persists edits that the read seam serves", () => {
  beforeAll(() => {
    expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  });

  // These tests mutate the shared ephemeral DB and cross connections, so a tx
  // rollback can't isolate them. Reset to seed values before each test, and
  // restore afterwards so sibling read-only suites see pristine seed data.
  beforeEach(resetContentTables);
  afterAll(resetContentTables);

  test("site_content and testimonial copy round-trip through getSiteContent/getTestimonials", async () => {
    await saveContent(edits);

    const site = await getSiteContent();
    expect(site.hero.headline).toBe("New headline");
    expect(site.hero.cta).toBe("Start today");
    expect(site.coach.name).toBe("Casey Lane");
    expect(site.coach.credentials).toEqual(["CSCS", "Powerlifting"]);
    expect(site.faqs[0].question).toBe("How soon will I see results?");
    expect(site.gymName).toBe("North Gym");
    expect(site.gymArea).toBe("Midtown");
    expect(site.packExpiryNote).toBe("Sessions lapse {days} days after purchase");
    expect(site.instagram).toBe("@caseytrains");
    expect(site.cancellationPolicy).toBe("Cancel 24h ahead for a full credit.");

    const [firstTestimonial] = await getTestimonials();
    expect(firstTestimonial.result).toBe("-30 lbs");
    expect(firstTestimonial.quote).toBe(
      "Down three sizes and lifting more than ever.",
    );

    // Untouched fields survive (hero kicker is not editable).
    expect(site.hero.kicker).toMatch(/Personal training/);
  });

  test("the admin content sections reflect the saved values", async () => {
    await saveContent(edits);
    const sections = await getContentSections();
    const hero = sections.find((s) => s.name === "Hero")!;
    expect(hero.fields.find((f) => f.label === "Headline")?.value).toBe(
      "New headline",
    );
  });

  test("setSitePhotoUrl stores a photo URL that getSiteContent returns", async () => {
    const url =
      "http://127.0.0.1:54321/storage/v1/object/public/coach-photos/x.webp";
    await setSitePhotoUrl({ slot: "coach" }, url);
    expect((await getSiteContent()).coach.photoUrl).toBe(url);

    await setSitePhotoUrl({ slot: "hero" }, url);
    expect((await getSiteContent()).hero.photoUrl).toBe(url);
  });

  test("setSitePhotoUrl can target a specific testimonial by id", async () => {
    const [first] = await getTestimonials();
    const url =
      "http://127.0.0.1:54321/storage/v1/object/public/coach-photos/t.webp";
    await setSitePhotoUrl(
      { slot: "testimonial", testimonialId: first.id },
      url,
    );

    const after = (await getTestimonials()).find((t) => t.id === first.id);
    expect(after?.photoUrl).toBe(url);
  });
});
