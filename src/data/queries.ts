import "server-only";
import { asc } from "drizzle-orm";
import { cacheLife } from "next/cache";
import { getDb, schema } from "@/db";
import {
  rowToAvailability,
  rowToPromoCode,
  rowToService,
  rowToSiteContent,
  rowToTestimonial,
} from "@/db/mappers";
import { buildBookingDays, nextWeekday } from "./schedule";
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
  const rows = await getDb()
    .select()
    .from(schema.promoCodes)
    .orderBy(asc(schema.promoCodes.sort));
  return rows.map(rowToPromoCode);
}

export async function getSiteContent(): Promise<SiteContent> {
  const [row] = await getDb().select().from(schema.siteContent).limit(1);
  if (!row) {
    throw new Error("site_content has not been seeded");
  }
  return rowToSiteContent(row);
}

export async function getTestimonials(): Promise<Testimonial[]> {
  const rows = await getDb()
    .select()
    .from(schema.testimonials)
    .orderBy(asc(schema.testimonials.sort));
  return rows.map(rowToTestimonial);
}

async function readAvailability() {
  const db = getDb();
  const [row] = await db.select().from(schema.availability).limit(1);
  if (!row) {
    throw new Error("availability has not been seeded");
  }
  const timeOffRows = await db
    .select()
    .from(schema.timeOff)
    .orderBy(asc(schema.timeOff.sort));
  return { row, timeOffRows };
}

export async function getAvailability(): Promise<Availability> {
  const { row, timeOffRows } = await readAvailability();
  return rowToAvailability(row, timeOffRows);
}

export async function getBookingDays(): Promise<BookingDay[]> {
  "use cache";
  cacheLife("minutes");
  const { row } = await readAvailability();
  const config = {
    slotTimes: row.slotTimes,
    bookedSlots: row.bookedSlots,
    minimumNoticeHours: row.minimumNoticeHours,
  };
  return buildBookingDays(new Date(), 7, config);
}

export async function getNextOpenSlot(): Promise<string | null> {
  for (const day of await getBookingDays()) {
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
  const [site, [testimonial], services] = await Promise.all([
    getSiteContent(),
    getTestimonials(),
    getAllServices(),
  ]);
  const [faq] = site.faqs;
  const expiryDays = Math.max(...services.map((s) => s.expiryDays));

  return [
    {
      name: "Hero",
      kicker: site.hero.kicker,
      fields: [
        { label: "Headline", value: site.hero.headline, max: 40, rows: 3 },
        {
          label: "Subheadline",
          value: site.hero.subheadline,
          max: 180,
          rows: 3,
        },
        { label: "Button text", value: site.hero.cta, max: 28, rows: 1 },
      ],
    },
    {
      name: "About",
      kicker: "Meet your coach",
      fields: [
        { label: "Your name", value: site.coach.name, max: 30, rows: 1 },
        { label: "Bio", value: site.coach.bio, max: 400, rows: 5 },
        {
          label: "Credentials (comma separated)",
          value: site.coach.credentials.join(", "),
          max: 120,
          rows: 1,
        },
      ],
    },
    {
      name: "Results",
      kicker: "Client results",
      fields: [
        {
          label: "Result headline",
          value: testimonial.result,
          max: 24,
          rows: 1,
        },
        { label: "Client quote", value: testimonial.quote, max: 220, rows: 3 },
        {
          label: "Client name · program",
          value: testimonial.attribution,
          max: 40,
          rows: 1,
        },
      ],
    },
    {
      name: "FAQ",
      kicker: "Questions",
      fields: [
        { label: "Question", value: faq.question, max: 80, rows: 1 },
        { label: "Answer", value: faq.answer, max: 300, rows: 3 },
      ],
    },
    {
      name: "Policies",
      kicker: "Policies",
      fields: [
        {
          label: "Cancellation policy",
          value: site.cancellationPolicy,
          max: 300,
          rows: 3,
        },
        {
          label: "Pack expiry note",
          value: `Packs expire ${expiryDays} days after purchase.`,
          max: 120,
          rows: 2,
        },
      ],
    },
    {
      name: "Contact",
      kicker: "Get in touch",
      fields: [
        {
          label: "Gym name & area",
          value: `${site.gymName}, ${site.gymArea}, Phoenix`,
          max: 60,
          rows: 1,
        },
        {
          label: "Instagram handle",
          value: site.instagram,
          max: 30,
          rows: 1,
        },
      ],
    },
  ];
}
