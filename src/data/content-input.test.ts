import { describe, expect, test } from "vitest";
import { siteContent, testimonials } from "./seed";
import {
  applyContentEdits,
  CONTENT_LIMITS,
  ContentValidationError,
  parseContentInput,
} from "./content-input";

// A complete, valid set of edited values keyed by the stable field keys the
// admin form posts. Values are chosen to sit within the designed char limits.
const validRaw = {
  heroHeadline: "Train hard.\nTrain smart.",
  heroSubheadline: "Coaching built around your goal.",
  heroCta: "Book now",
  coachName: "Jordan Ames",
  coachBio: "I coach lifters in Phoenix.",
  coachCredentials: "NASM-CPT, Nutrition, CPR / AED",
  resultHeadline: "-42 lbs",
  resultQuote: "Best shape of my life.",
  resultAttribution: "Sam R. · 12-week pack",
  faqQuestion: "Do I need to be fit to start?",
  faqAnswer: "No — the first session meets you where you are.",
  cancellationPolicy: "Cancel up to 24h before, no charge.",
  packExpiryNote: "Packs expire {days} days after purchase",
  gym: "Iron Yard, Arcadia, Phoenix",
  instagram: "@jordantrains",
};

describe("parseContentInput", () => {
  test("accepts valid values and returns typed edits", () => {
    const edits = parseContentInput(validRaw);
    expect(edits.heroHeadline).toBe("Train hard.\nTrain smart.");
    expect(edits.coachCredentials).toEqual(["NASM-CPT", "Nutrition", "CPR / AED"]);
    expect(edits.instagram).toBe("@jordantrains");
  });

  test("rejects a headline over its character limit", () => {
    const tooLong = "x".repeat(CONTENT_LIMITS.heroHeadline + 1);
    expect(() =>
      parseContentInput({ ...validRaw, heroHeadline: tooLong }),
    ).toThrow(ContentValidationError);
  });

  test("rejects an empty required field", () => {
    expect(() => parseContentInput({ ...validRaw, coachName: "" })).toThrow(
      ContentValidationError,
    );
  });

  test("trims surrounding whitespace on single-line fields", () => {
    const edits = parseContentInput({ ...validRaw, instagram: "  @foo  " });
    expect(edits.instagram).toBe("@foo");
  });

  test("rejects unknown extra keys instead of trusting them", () => {
    expect(() =>
      parseContentInput({ ...validRaw, published: "false", id: "x" }),
    ).toThrow(ContentValidationError);
  });

  test("caps the pack expiry note at 120 characters", () => {
    expect(() =>
      parseContentInput({ ...validRaw, packExpiryNote: "x".repeat(121) }),
    ).toThrow(ContentValidationError);
    expect(
      parseContentInput({ ...validRaw, packExpiryNote: "x".repeat(120) })
        .packExpiryNote,
    ).toHaveLength(120);
  });

  test("gym name & area is one field: the name is before the first comma", () => {
    const edits = parseContentInput(validRaw);
    expect(edits.gymName).toBe("Iron Yard");
    expect(edits.gymArea).toBe("Arcadia, Phoenix");
    const nameOnly = parseContentInput({ ...validRaw, gym: "Iron Yard" });
    expect(nameOnly.gymName).toBe("Iron Yard");
    expect(nameOnly.gymArea).toBe("");
  });

  test("gym name & area is capped at 60 and needs a name", () => {
    expect(() =>
      parseContentInput({ ...validRaw, gym: "x".repeat(61) }),
    ).toThrow(ContentValidationError);
    expect(() => parseContentInput({ ...validRaw, gym: ", Arcadia" })).toThrow(
      ContentValidationError,
    );
  });
});

describe("applyContentEdits", () => {
  test("merges edits onto the existing content without dropping untouched fields", () => {
    const edits = parseContentInput(validRaw);
    const { content, testimonial } = applyContentEdits(
      siteContent,
      testimonials[0],
      edits,
    );

    // Edited fields are updated.
    expect(content.hero.headline).toBe("Train hard.\nTrain smart.");
    expect(content.coach.name).toBe("Jordan Ames");
    expect(content.coach.credentials).toEqual([
      "NASM-CPT",
      "Nutrition",
      "CPR / AED",
    ]);
    expect(content.faqs[0].question).toBe("Do I need to be fit to start?");
    expect(content.gymName).toBe("Iron Yard");
    expect(content.gymArea).toBe("Arcadia, Phoenix");
    expect(content.packExpiryNote).toBe(
      "Packs expire {days} days after purchase",
    );
    expect(content.instagram).toBe("@jordantrains");
    expect(testimonial.result).toBe("-42 lbs");

    // Non-editable fields survive untouched.
    expect(content.hero.kicker).toBe(siteContent.hero.kicker);
    expect(content.hero.photoUrl).toBe(siteContent.hero.photoUrl);
    expect(content.stats).toEqual(siteContent.stats);
    expect(content.faqs.slice(1)).toEqual(siteContent.faqs.slice(1));
    expect(testimonial.id).toBe(testimonials[0].id);
    expect(testimonial.photoUrl).toBe(testimonials[0].photoUrl);
  });
});
