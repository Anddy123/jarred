import { sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
} from "drizzle-orm/pg-core";
import type { DayHours, Faq, Service, SiteContent } from "../data/types";

// Public-read policy helper: anon + authenticated may SELECT rows matching `using`.
// Writes are performed by the service-role client, which bypasses RLS entirely.
const publicRead = (name: string, using = sql`true`) =>
  pgPolicy(name, {
    for: "select",
    to: ["anon", "authenticated"],
    using,
  });

// services ------------------------------------------------------------------
export const services = pgTable(
  "services",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    type: text("type").notNull(),
    priceCents: integer("price_cents").notNull(),
    sessions: integer("sessions").notNull(),
    minutes: integer("minutes").notNull(),
    expiryDays: integer("expiry_days").notNull(),
    badge: text("badge").notNull(),
    description: text("description").notNull(),
    live: boolean("live").notNull(),
    sold30d: integer("sold_30d").notNull(),
    booking: jsonb("booking").$type<Service["booking"]>().notNull(),
    pricing: jsonb("pricing").$type<Service["pricing"]>(),
    sort: integer("sort").notNull().default(0),
  },
  () => [publicRead("services_public_read_live", sql`live = true`)],
).enableRLS();

// promo_codes ---------------------------------------------------------------
// Admin-only data (never shown on public pages). RLS on, no public-read policy
// means anon/authenticated cannot read; only the service-role client can.
export const promoCodes = pgTable(
  "promo_codes",
  {
    code: text("code").primaryKey(),
    discount: text("discount").notNull(),
    uses: text("uses").notNull(),
    expires: text("expires").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  () => [],
).enableRLS();

// site_content --------------------------------------------------------------
// Single logical row keyed by a constant id. `published` gates public read.
export const siteContent = pgTable(
  "site_content",
  {
    id: text("id").primaryKey(),
    brand: text("brand").notNull(),
    hero: jsonb("hero").$type<SiteContent["hero"]>().notNull(),
    stats: jsonb("stats").$type<SiteContent["stats"]>().notNull(),
    coach: jsonb("coach").$type<SiteContent["coach"]>().notNull(),
    gymName: text("gym_name").notNull(),
    gymArea: text("gym_area").notNull(),
    instagram: text("instagram").notNull(),
    location: text("location").notNull(),
    cancellationHours: integer("cancellation_hours").notNull(),
    cancellationPolicy: text("cancellation_policy").notNull(),
    faqs: jsonb("faqs").$type<Faq[]>().notNull(),
    published: boolean("published").notNull().default(true),
  },
  () => [publicRead("site_content_public_read_published", sql`published = true`)],
).enableRLS();

// testimonials --------------------------------------------------------------
export const testimonials = pgTable(
  "testimonials",
  {
    id: text("id").primaryKey(),
    result: text("result").notNull(),
    quote: text("quote").notNull(),
    attribution: text("attribution").notNull(),
    photoUrl: text("photo_url"),
    published: boolean("published").notNull().default(true),
    sort: integer("sort").notNull().default(0),
  },
  () => [
    publicRead("testimonials_public_read_published", sql`published = true`),
  ],
).enableRLS();

// availability --------------------------------------------------------------
// Single logical row keyed by a constant id. Holds both the admin-editable
// weekly hours/rules and the scheduling engine inputs (slot times, booked
// slot indexes, minimum notice) that drive getBookingDays.
export const availability = pgTable(
  "availability",
  {
    id: text("id").primaryKey(),
    days: jsonb("days").$type<DayHours[]>().notNull(),
    rules: jsonb("rules")
      .$type<{ label: string; options: string[]; value: string }[]>()
      .notNull(),
    slotTimes: jsonb("slot_times").$type<string[]>().notNull(),
    bookedSlots: jsonb("booked_slots").$type<number[][]>().notNull(),
    minimumNoticeHours: integer("minimum_notice_hours").notNull(),
  },
  () => [publicRead("availability_public_read")],
).enableRLS();

// time_off ------------------------------------------------------------------
export const timeOff = pgTable(
  "time_off",
  {
    id: text("id").primaryKey(),
    dates: text("dates").notNull(),
    reason: text("reason").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  () => [publicRead("time_off_public_read")],
).enableRLS();
