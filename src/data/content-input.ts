import { z } from "zod";
import type { SiteContent, Testimonial } from "./types";

// Pure validation + merge for the admin content editor. No I/O, no DB, no
// `server-only` — the server action imports these and the unit tests exercise
// them directly.
//
// The editable fields map to stable keys the form posts. Character limits are
// the same ones `getContentSections()` surfaces to the UI; they live here (and
// there) rather than in the DB, per the read-seam note. The server action
// re-validates with this schema so a hand-crafted POST can't exceed a limit.

export const CONTENT_LIMITS = {
  heroHeadline: 40,
  heroSubheadline: 180,
  heroCta: 28,
  coachName: 30,
  coachBio: 400,
  coachCredentials: 120,
  resultHeadline: 24,
  resultQuote: 220,
  resultAttribution: 40,
  faqQuestion: 80,
  faqAnswer: 300,
  cancellationPolicy: 300,
  gymName: 40,
  gymArea: 40,
  instagram: 30,
} as const;

export class ContentValidationError extends Error {
  readonly issues: { field: string; message: string }[];

  constructor(issues: { field: string; message: string }[]) {
    super("Some fields need fixing before this can be saved.");
    this.name = "ContentValidationError";
    this.issues = issues;
  }
}

// A single-line field: trimmed, required, capped.
const line = (max: number) =>
  z.string().trim().min(1, "Required").max(max, `Keep this under ${max} characters`);

// A multi-line field keeps internal newlines but trims the ends.
const block = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().min(1, "Required").max(max, `Keep this under ${max} characters`));

const schema = z.object({
  heroHeadline: block(CONTENT_LIMITS.heroHeadline),
  heroSubheadline: block(CONTENT_LIMITS.heroSubheadline),
  heroCta: line(CONTENT_LIMITS.heroCta),
  coachName: line(CONTENT_LIMITS.coachName),
  coachBio: block(CONTENT_LIMITS.coachBio),
  coachCredentials: line(CONTENT_LIMITS.coachCredentials),
  resultHeadline: line(CONTENT_LIMITS.resultHeadline),
  resultQuote: block(CONTENT_LIMITS.resultQuote),
  resultAttribution: line(CONTENT_LIMITS.resultAttribution),
  faqQuestion: line(CONTENT_LIMITS.faqQuestion),
  faqAnswer: block(CONTENT_LIMITS.faqAnswer),
  cancellationPolicy: block(CONTENT_LIMITS.cancellationPolicy),
  gymName: line(CONTENT_LIMITS.gymName),
  gymArea: line(CONTENT_LIMITS.gymArea),
  instagram: line(CONTENT_LIMITS.instagram),
});

export type ContentEdits = Omit<z.infer<typeof schema>, "coachCredentials"> & {
  coachCredentials: string[];
};

export function parseContentInput(raw: unknown): ContentEdits {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ContentValidationError(
      result.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? ""),
        message: issue.message,
      })),
    );
  }

  const { coachCredentials, ...rest } = result.data;
  return {
    ...rest,
    coachCredentials: coachCredentials
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  };
}

// Merge the edits onto the current content, preserving every field the editor
// does not expose (hero kicker, photo URLs, stats, remaining FAQs, etc.).
export function applyContentEdits(
  content: SiteContent,
  testimonial: Testimonial,
  edits: ContentEdits,
): { content: SiteContent; testimonial: Testimonial } {
  const [firstFaq, ...restFaqs] = content.faqs;
  return {
    content: {
      ...content,
      hero: {
        ...content.hero,
        headline: edits.heroHeadline,
        subheadline: edits.heroSubheadline,
        cta: edits.heroCta,
      },
      coach: {
        ...content.coach,
        name: edits.coachName,
        bio: edits.coachBio,
        credentials: edits.coachCredentials,
      },
      gymName: edits.gymName,
      gymArea: edits.gymArea,
      instagram: edits.instagram,
      cancellationPolicy: edits.cancellationPolicy,
      faqs: [
        { ...firstFaq, question: edits.faqQuestion, answer: edits.faqAnswer },
        ...restFaqs,
      ],
    },
    testimonial: {
      ...testimonial,
      result: edits.resultHeadline,
      quote: edits.resultQuote,
      attribution: edits.resultAttribution,
    },
  };
}
