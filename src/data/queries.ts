import "server-only";
import { cacheLife } from "next/cache";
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

// Every read goes through this file. It returns seed data until the database exists.

export async function getAllServices(): Promise<Service[]> {
  return seed.services;
}

export async function getLiveServices(): Promise<Service[]> {
  return seed.services.filter((service) => service.live);
}

export async function getPromoCodes(): Promise<PromoCode[]> {
  return seed.promoCodes;
}

export async function getSiteContent(): Promise<SiteContent> {
  return seed.siteContent;
}

export async function getTestimonials(): Promise<Testimonial[]> {
  return seed.testimonials;
}

export async function getAvailability(): Promise<Availability> {
  return seed.availability;
}

export async function getBookingDays(): Promise<BookingDay[]> {
  "use cache";
  cacheLife("minutes");
  return buildBookingDays(new Date());
}

export async function getNextOpenSlot(): Promise<string | null> {
  for (const day of await getBookingDays()) {
    const slot = day.slots.find((candidate) => !candidate.taken);
    if (slot) return `${day.weekday} · ${slot.label} · In-person`;
  }
  return null;
}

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
  const site = seed.siteContent;
  const [testimonial] = seed.testimonials;
  const [faq] = site.faqs;
  const expiryDays = Math.max(...seed.services.map((s) => s.expiryDays));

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
