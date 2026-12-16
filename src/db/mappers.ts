import type {
  Availability,
  PromoCode,
  Service,
  SiteContent,
  Testimonial,
} from "@/data/types";
import type {
  availability,
  promoCodes,
  services,
  siteContent,
  testimonials,
  timeOff,
} from "./schema";

// Pure, DB-free mappers between `postgres` rows and the `types.ts` shapes the
// UI renders. Keeping them pure lets `queries.ts` stay a thin read seam and
// lets us unit-test the translation without a database.

type ServiceRow = typeof services.$inferSelect;
type PromoCodeRow = typeof promoCodes.$inferSelect;
type SiteContentRow = typeof siteContent.$inferSelect;
type TestimonialRow = typeof testimonials.$inferSelect;
type AvailabilityRow = typeof availability.$inferSelect;
type TimeOffRow = typeof timeOff.$inferSelect;

// services ------------------------------------------------------------------
export function rowToService(row: ServiceRow): Service {
  return {
    id: row.id,
    name: row.name,
    type: row.type as Service["type"],
    priceCents: row.priceCents,
    sessions: row.sessions,
    minutes: row.minutes,
    expiryDays: row.expiryDays,
    badge: row.badge,
    description: row.description,
    live: row.live,
    sold30d: row.sold30d,
    booking: row.booking,
    pricing: row.pricing ?? null,
  };
}

export function toServiceRow(service: Service, sort: number): ServiceRow {
  return {
    id: service.id,
    name: service.name,
    type: service.type,
    priceCents: service.priceCents,
    sessions: service.sessions,
    minutes: service.minutes,
    expiryDays: service.expiryDays,
    badge: service.badge,
    description: service.description,
    live: service.live,
    sold30d: service.sold30d,
    booking: service.booking,
    pricing: service.pricing,
    sort,
  };
}

// promo_codes ---------------------------------------------------------------
export function rowToPromoCode(row: PromoCodeRow): PromoCode {
  return {
    code: row.code,
    discount: row.discount,
    uses: row.uses,
    expires: row.expires,
  };
}

export function toPromoCodeRow(promo: PromoCode, sort: number): PromoCodeRow {
  return { ...promo, sort };
}

// site_content --------------------------------------------------------------
export const SITE_CONTENT_ID = "default";

export function rowToSiteContent(row: SiteContentRow): SiteContent {
  return {
    brand: row.brand,
    hero: row.hero,
    stats: row.stats,
    coach: row.coach,
    gymName: row.gymName,
    gymArea: row.gymArea,
    instagram: row.instagram,
    location: row.location,
    cancellationHours: row.cancellationHours,
    cancellationPolicy: row.cancellationPolicy,
    faqs: row.faqs,
  };
}

export function toSiteContentRow(content: SiteContent): SiteContentRow {
  return {
    id: SITE_CONTENT_ID,
    brand: content.brand,
    hero: content.hero,
    stats: content.stats,
    coach: content.coach,
    gymName: content.gymName,
    gymArea: content.gymArea,
    instagram: content.instagram,
    location: content.location,
    cancellationHours: content.cancellationHours,
    cancellationPolicy: content.cancellationPolicy,
    faqs: content.faqs,
    published: true,
  };
}

// testimonials --------------------------------------------------------------
export function rowToTestimonial(row: TestimonialRow): Testimonial {
  return {
    id: row.id,
    result: row.result,
    quote: row.quote,
    attribution: row.attribution,
    photoUrl: row.photoUrl ?? null,
  };
}

export function toTestimonialRow(
  testimonial: Testimonial,
  sort: number,
): TestimonialRow {
  return {
    id: testimonial.id,
    result: testimonial.result,
    quote: testimonial.quote,
    attribution: testimonial.attribution,
    photoUrl: testimonial.photoUrl,
    published: true,
    sort,
  };
}

// availability + time_off ---------------------------------------------------
export const AVAILABILITY_ID = "default";

export function rowToTimeOffEntry(
  row: TimeOffRow,
): Availability["timeOff"][number] {
  return { dates: row.dates, reason: row.reason };
}

export function rowToAvailability(
  row: AvailabilityRow,
  timeOffRows: TimeOffRow[],
): Availability {
  return {
    days: row.days,
    rules: row.rules,
    timeOff: timeOffRows.map(rowToTimeOffEntry),
  };
}
