import "server-only";
import { asc } from "drizzle-orm";
import { cacheLife, cacheTag, io } from "next/cache";
import { getDb, schema } from "@/db";
import {
  rowToAvailability,
  rowToPromoCode,
  rowToService,
  rowToSiteContent,
  rowToTestimonial,
} from "@/db/mappers";
import { CACHE_TAGS } from "./cache-tags";
import { CONTENT_LIMITS } from "./content-input";
import { readCalendar } from "./booking/calendar";
import { buildBookingDays, nextWeekday, parseScheduleRules } from "./schedule";
import * as seed from "./seed";
import type {
  Availability,
  BookingDay,
  ContentSection,
  PortalToday,
  PromoCode,
  Service,
  SiteContent,
  Testimonial,
} from "./types";

// Every read goes through this file. Bodies query Postgres via Drizzle; the
// return shapes are kept byte-identical to the former seed objects so every
// caller renders unchanged. Writes (admin edits) use the service-role client
// in later tickets; these reads go through the same connection, which has
// service-role access locally, so RLS public-read rules don't hide data here.

export async function getAllServices(): Promise<Service[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.services);
  const rows = await getDb()
    .select()
    .from(schema.services)
    .orderBy(asc(schema.services.sort));
  return rows.map(rowToService);
}

export async function getLiveServices(): Promise<Service[]> {
  return (await getAllServices()).filter((service) => service.live);
}

export async function getPromoCodes(): Promise<PromoCode[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.promoCodes);
  const rows = await getDb()
    .select()
    .from(schema.promoCodes)
    .orderBy(asc(schema.promoCodes.sort));
  return rows.map(rowToPromoCode);
}

export async function getSiteContent(): Promise<SiteContent> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.content);
  const [row] = await getDb().select().from(schema.siteContent).limit(1);
  if (!row) {
    throw new Error("site_content has not been seeded");
  }
  return rowToSiteContent(row);
}

export async function getTestimonials(): Promise<Testimonial[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.content);
  const rows = await getDb()
    .select()
    .from(schema.testimonials)
    .orderBy(asc(schema.testimonials.sort));
  return rows.map(rowToTestimonial);
}

export async function getAvailability(): Promise<Availability> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.availability);
  const db = getDb();
  const [row] = await db.select().from(schema.availability).limit(1);
  if (!row) {
    throw new Error("availability has not been seeded");
  }
  const timeOffRows = await db
    .select()
    .from(schema.timeOff)
    .orderBy(asc(schema.timeOff.sort));
  return rowToAvailability(row, timeOffRows);
}

/** How late a client may cancel for free: the rule the coach edits in admin. */
export async function getCancellationHours(): Promise<number> {
  return parseScheduleRules((await getAvailability()).rules).lateCancelHours;
}

/**
 * The bookable days for each session length. Not cached: /book has to show what
 * is open now. Pass the visitor's own pending hold so it doesn't block them.
 */
export async function getBookingDays(
  sessionMinutes: number[],
  ownHoldId?: string,
): Promise<Record<number, BookingDay[]>> {
  // Keeps the clock out of prerendered output (a no-op inside "use cache").
  await io();
  const calendar = await readCalendar(getDb(), {
    now: new Date(),
    minutes: 0,
    excludeBookingId: ownHoldId,
  });
  return Object.fromEntries(
    sessionMinutes.map((minutes) => [
      minutes,
      buildBookingDays({ ...calendar, minutes }),
    ]),
  );
}

// Bookings refresh the tag, but a hold that lapses doesn't, hence the short life.
export async function getNextOpenSlot(): Promise<string | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 600 });
  cacheTag(CACHE_TAGS.availability, CACHE_TAGS.services);
  const single = (await getLiveServices()).find(
    (service) => service.type === "single",
  );
  const minutes = single?.minutes ?? 60;
  const { [minutes]: days } = await getBookingDays([minutes]);
  for (const day of days) {
    const slot = day.slots.find((candidate) => !candidate.taken);
    if (slot) return `${day.weekday} · ${slot.label} · In-person`;
  }
  return null;
}

// Portal is per-client data with no table in #1's scope (clients arrive in #2,
// pack balances/sessions in #4/#5). It stays backed by the seed demo client
// until those tickets introduce the owning tables.
export async function getPortalToday(): Promise<PortalToday> {
  "use cache";
  cacheLife("minutes");
  const { nextSession, ...rest } = seed.portal;
  return {
    ...rest,
    nextSession: {
      date: nextWeekday(new Date(), nextSession.weekday),
      detail: nextSession.detail,
    },
  };
}

export async function getContentSections(): Promise<ContentSection[]> {
  const [site, [testimonial]] = await Promise.all([
    getSiteContent(),
    getTestimonials(),
  ]);
  const [faq] = site.faqs;

  // Each field carries a stable `key` that the save action's Zod schema
  // (content-input.ts) validates against; the char limits mirror CONTENT_LIMITS
  // there. Keys are the single source of truth tying the editor to the action.
  return [
    {
      name: "Hero",
      kicker: site.hero.kicker,
      photo: {
        target: { slot: "hero" },
        url: site.hero.photoUrl,
        label: "Hero photo",
      },
      fields: [
        {
          key: "heroHeadline",
          label: "Headline",
          value: site.hero.headline,
          max: CONTENT_LIMITS.heroHeadline,
          rows: 3,
        },
        {
          key: "heroSubheadline",
          label: "Subheadline",
          value: site.hero.subheadline,
          max: CONTENT_LIMITS.heroSubheadline,
          rows: 3,
        },
        {
          key: "heroCta",
          label: "Button text",
          value: site.hero.cta,
          max: CONTENT_LIMITS.heroCta,
          rows: 1,
        },
      ],
    },
    {
      name: "About",
      kicker: "Meet your coach",
      photo: {
        target: { slot: "coach" },
        url: site.coach.photoUrl,
        label: "Coach portrait",
      },
      fields: [
        {
          key: "coachName",
          label: "Your name",
          value: site.coach.name,
          max: CONTENT_LIMITS.coachName,
          rows: 1,
        },
        {
          key: "coachBio",
          label: "Bio",
          value: site.coach.bio,
          max: CONTENT_LIMITS.coachBio,
          rows: 5,
        },
        {
          key: "coachCredentials",
          label: "Credentials (comma separated)",
          value: site.coach.credentials.join(", "),
          max: CONTENT_LIMITS.coachCredentials,
          rows: 1,
        },
      ],
    },
    {
      name: "Results",
      kicker: "Client results",
      photo: {
        target: { slot: "testimonial", testimonialId: testimonial.id },
        url: testimonial.photoUrl,
        label: "Client photo",
      },
      fields: [
        {
          key: "resultHeadline",
          label: "Result headline",
          value: testimonial.result,
          max: CONTENT_LIMITS.resultHeadline,
          rows: 1,
        },
        {
          key: "resultQuote",
          label: "Client quote",
          value: testimonial.quote,
          max: CONTENT_LIMITS.resultQuote,
          rows: 3,
        },
        {
          key: "resultAttribution",
          label: "Client name · program",
          value: testimonial.attribution,
          max: CONTENT_LIMITS.resultAttribution,
          rows: 1,
        },
      ],
    },
    {
      name: "FAQ",
      kicker: "Questions",
      fields: [
        {
          key: "faqQuestion",
          label: "Question",
          value: faq.question,
          max: CONTENT_LIMITS.faqQuestion,
          rows: 1,
        },
        {
          key: "faqAnswer",
          label: "Answer",
          value: faq.answer,
          max: CONTENT_LIMITS.faqAnswer,
          rows: 3,
        },
      ],
    },
    {
      name: "Policies",
      kicker: "Policies",
      fields: [
        {
          key: "cancellationPolicy",
          label: "Cancellation policy",
          value: site.cancellationPolicy,
          max: CONTENT_LIMITS.cancellationPolicy,
          rows: 3,
        },
      ],
    },
    {
      name: "Contact",
      kicker: "Get in touch",
      fields: [
        {
          key: "gymName",
          label: "Gym name",
          value: site.gymName,
          max: CONTENT_LIMITS.gymName,
          rows: 1,
        },
        {
          key: "gymArea",
          label: "Area",
          value: site.gymArea,
          max: CONTENT_LIMITS.gymArea,
          rows: 1,
        },
        {
          key: "instagram",
          label: "Instagram handle",
          value: site.instagram,
          max: CONTENT_LIMITS.instagram,
          rows: 1,
        },
      ],
    },
  ];
}
