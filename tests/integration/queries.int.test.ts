import { beforeAll, describe, expect, test } from "vitest";
import * as seed from "@/data/seed";
import {
  getAllServices,
  getAvailability,
  getBookingDays,
  getContentSections,
  getLiveServices,
  getPromoCodes,
  getSiteContent,
  getTestimonials,
} from "@/data/queries";
import { buildBookingDays } from "@/data/schedule";

// These run against a freshly-seeded ephemeral DB (global-setup). They assert
// the read seam returns exactly what the pages rendered from the seed before,
// which is the "renders identically" acceptance criterion.

describe("data layer reads from the database", () => {
  beforeAll(() => {
    // The global setup has set DATABASE_URL to the ephemeral DB by now.
    expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  });

  test("getAllServices returns every seeded service in order", async () => {
    expect(await getAllServices()).toEqual(seed.services);
  });

  test("getLiveServices returns only live services", async () => {
    expect(await getLiveServices()).toEqual(
      seed.services.filter((s) => s.live),
    );
  });

  test("getPromoCodes returns the seeded promo codes", async () => {
    expect(await getPromoCodes()).toEqual(seed.promoCodes);
  });

  test("getSiteContent returns the whole SiteContent object", async () => {
    expect(await getSiteContent()).toEqual(seed.siteContent);
  });

  test("getTestimonials returns the seeded testimonials", async () => {
    expect(await getTestimonials()).toEqual(seed.testimonials);
  });

  test("getAvailability returns days, rules and time off", async () => {
    expect(await getAvailability()).toEqual(seed.availability);
  });

  test("getBookingDays uses the DB schedule config and matches the pure build", async () => {
    const days = await getBookingDays();
    expect(days).toHaveLength(7);
    // Same slot labels the pure engine produces from the seed config.
    const expected = buildBookingDays(new Date(), 7, {
      slotTimes: seed.slotTimes,
      bookedSlots: seed.bookedSlots,
      minimumNoticeHours: seed.minimumNoticeHours,
    });
    expect(days.map((d) => d.slots.map((s) => s.label))).toEqual(
      expected.map((d) => d.slots.map((s) => s.label)),
    );
  });

  test("getContentSections derives admin field groups from DB content", async () => {
    const sections = await getContentSections();
    const hero = sections.find((s) => s.name === "Hero")!;
    expect(hero.fields[0]).toEqual({
      key: "heroHeadline",
      label: "Headline",
      value: seed.siteContent.hero.headline,
      max: 40,
      rows: 3,
    });
    // Char limits live in the derivation, not the DB.
    expect(sections.every((s) => s.fields.every((f) => f.max > 0))).toBe(true);
    // Each photo-owning section exposes its upload target + current URL.
    expect(hero.photo?.target).toEqual({ slot: "hero" });
    expect(hero.photo?.url).toBe(seed.siteContent.hero.photoUrl);
  });
});
