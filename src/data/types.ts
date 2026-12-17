export type ServiceType = "single" | "pack" | "group" | "sub";

export interface Service {
  id: string;
  name: string;
  type: ServiceType;
  priceCents: number;
  sessions: number;
  minutes: number;
  expiryDays: number;
  badge: string;
  description: string;
  live: boolean;
  sold30d: number;
  booking: { tag: string; description: string; unit: string; where: string };
  pricing: { label: string; description: string; cta: string } | null;
}

/**
 * - active: works at checkout
 * - expired / used-up: Stripe stopped accepting it by itself
 * - off: the coach switched it off, or it never worked
 * - unfinished: creating it was interrupted; switching it off cleans up
 * - unknown: Stripe can't be reached
 */
export type PromoStatus =
  "active" | "expired" | "used-up" | "off" | "unfinished" | "unknown";

export interface PromoCode {
  /** Our row's id, or the Stripe id for a code made in the Stripe dashboard. */
  id: string;
  code: string;
  percentOff: number | null;
  amountOffCents: number | null;
  maxRedemptions: number | null;
  expiresAt: string | null;
  /** Null when Stripe can't be reached. */
  uses: number | null;
  status: PromoStatus;
}

export interface Testimonial {
  id: string;
  result: string;
  quote: string;
  attribution: string;
  photoUrl: string | null;
}

export interface Faq {
  question: string;
  answer: string;
}

export interface SiteContent {
  brand: string;
  hero: {
    kicker: string;
    headline: string;
    subheadline: string;
    cta: string;
    photoUrl: string | null;
  };
  stats: { value: string; label: string }[];
  coach: {
    name: string;
    bio: string;
    credentials: string[];
    photoUrl: string | null;
  };
  gymName: string;
  gymArea: string;
  instagram: string;
  location: string;
  cancellationHours: number;
  cancellationPolicy: string;
  faqs: Faq[];
}

export interface BookingSlot {
  label: string;
  startsAt: string;
  taken: boolean;
}

export interface BookingDay {
  id: string;
  weekday: string;
  day: number;
  label: string;
  month: string;
  slots: BookingSlot[];
}

export interface Exercise {
  name: string;
  target: string;
  cue: string;
  sets: number;
  reps: string;
  done: number;
}

export type WeekDayStatus = "done" | "today" | "session" | "plan" | "rest";

export interface PortalToday {
  clientName: string;
  initials: string;
  week: string;
  weekDays: { day: string; status: WeekDayStatus }[];
  workout: { label: string; title: string; exercises: Exercise[] };
  nextSession: { date: string; detail: string };
  pack: { left: number; total: number };
}

export interface DayHours {
  name: string;
  on: boolean;
  blocks: { from: string; to: string }[];
}

export interface Availability {
  days: DayHours[];
  rules: { label: string; options: string[]; value: string }[];
  timeOff: { dates: string; reason: string }[];
}

export interface ContentField {
  /** Stable form key the save action validates against (see content-input). */
  key: string;
  label: string;
  value: string;
  max: number;
  rows: number;
}

/** Which photo this section's upload slot targets, if any. */
export type ContentPhotoSlot =
  | { slot: "hero" }
  | { slot: "coach" }
  | { slot: "testimonial"; testimonialId: string };

export interface ContentSection {
  name: string;
  kicker: string;
  fields: ContentField[];
  photo?: { target: ContentPhotoSlot; url: string | null; label: string };
}
