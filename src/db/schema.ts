import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authenticatedRole } from "drizzle-orm/supabase";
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
    /** Bookings and purchases refer to services, so they are never deleted. */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    publicRead("services_public_read_live", sql`live = true`),
    check(
      "services_archived_not_live",
      sql`${table.archivedAt} is null or not ${table.live}`,
    ),
  ],
).enableRLS();

// promo_codes ---------------------------------------------------------------
// The coach's record of each code. Stripe decides whether a code works and counts
// its uses; src/data/promos/list.ts reads both from there. A row is `creating`
// until Stripe has the code. Admin only: RLS on, no policies.
export const promoCodes = pgTable(
  "promo_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    percentOff: integer("percent_off"),
    amountOffCents: integer("amount_off_cents"),
    /** Null means unlimited. */
    maxRedemptions: integer("max_redemptions"),
    /** Null means never. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    status: text("status")
      .$type<"creating" | "active" | "inactive">()
      .notNull(),
    stripePromotionCodeId: text("stripe_promotion_code_id").unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // As in Stripe, a code can be used again once the old one is off.
    uniqueIndex("promo_codes_code_in_use")
      .on(sql`upper(${table.code})`)
      .where(sql`${table.status} <> 'inactive'`),
    check(
      "promo_codes_status",
      sql`${table.status} in ('creating', 'active', 'inactive')`,
    ),
    check(
      "promo_codes_active_in_stripe",
      sql`${table.status} <> 'active' or ${table.stripePromotionCodeId} is not null`,
    ),
    check(
      "promo_codes_one_discount",
      sql`num_nonnulls(${table.percentOff}, ${table.amountOffCents}) = 1`,
    ),
  ],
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
    cancellationPolicy: text("cancellation_policy").notNull(),
    packExpiryNote: text("pack_expiry_note")
      .notNull()
      .default("Packs expire {days} days after purchase"),
    faqs: jsonb("faqs").$type<Faq[]>().notNull(),
    published: boolean("published").notNull().default(true),
  },
  () => [
    publicRead("site_content_public_read_published", sql`published = true`),
  ],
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
// Single logical row keyed by a constant id: the admin-editable weekly hours and
// booking rules. The slot engine (src/data/schedule.ts) reads both as saved.
export const availability = pgTable(
  "availability",
  {
    id: text("id").primaryKey(),
    days: jsonb("days").$type<DayHours[]>().notNull(),
    rules: jsonb("rules")
      .$type<{ label: string; options: string[]; value: string }[]>()
      .notNull(),
  },
  () => [publicRead("availability_public_read")],
).enableRLS();

// time_off ------------------------------------------------------------------
// `dates` is what the coach typed; starts_on/ends_on are the Phoenix dates it was
// read as when saved. They are null only on rows older than those columns.
export const timeOff = pgTable(
  "time_off",
  {
    id: text("id").primaryKey(),
    dates: text("dates").notNull(),
    startsOn: date("starts_on"),
    endsOn: date("ends_on"),
    reason: text("reason").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  () => [publicRead("time_off_public_read")],
).enableRLS();

// clients -------------------------------------------------------------------
// One row per person, unique on the lowercased email. `userId` is their Supabase
// auth user: null until it is provisioned by the payment webhook or by a first
// sign-in with the same verified email. We deliberately do NOT declare a foreign
// key to `auth.users`: that table is managed by GoTrue in the `auth` schema and
// is absent from a plain `CREATE DATABASE` (our ephemeral test DBs).
//
// RLS: a client may only read its own row. Every write goes through the server
// connection, so a signed-in user can't claim somebody else's email.
export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").unique(),
    email: text("email").notNull(),
    name: text("name"),
    phone: text("phone"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("clients_email_lower_unique").on(sql`lower(${table.email})`),
    pgPolicy("clients_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`(select auth.uid()) = ${table.userId}`,
    }),
  ],
).enableRLS();

// purchases -----------------------------------------------------------------
// One row per paid single session or pack, written only by the Stripe webhook.
// The balance is never stored: it is `sessions` minus the bookings against the
// purchase that are confirmed, live-pending, or cancelled with the credit
// consumed. RLS on with no policies: server connection only.
export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    serviceId: text("service_id")
      .notNull()
      .references(() => services.id),
    sessions: integer("sessions").notNull(),
    /** How long one session is, as sold. The service may have changed since. */
    minutes: integer("minutes").notNull(),
    /** Null means the sessions never expire. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** What was actually charged, after any discount. */
    amountPaidCents: integer("amount_paid_cents").notNull(),
    status: text("status")
      .$type<"active" | "refunded">()
      .notNull()
      .default("active"),
    stripeCheckoutSessionId: text("stripe_checkout_session_id")
      .notNull()
      .unique(),
    /** Null when a discount brought the charge to zero. */
    stripePaymentIntentId: text("stripe_payment_intent_id").unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("purchases_client_id_idx").on(table.clientId),
    check("purchases_status", sql`${table.status} in ('active', 'refunded')`),
  ],
).enableRLS();

// bookings ------------------------------------------------------------------
// A row is a hold (`pending` until hold_expires_at) that the webhook confirms.
// The migration also adds an exclusion constraint drizzle can't express:
// `bookings_no_overlap` stops two non-cancelled bookings sharing any minute.
// RLS on with no policies: server connection only.
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null while a guest is still paying. */
    clientId: uuid("client_id").references(() => clients.id),
    serviceId: text("service_id")
      .notNull()
      .references(() => services.id),
    purchaseId: uuid("purchase_id").references(() => purchases.id),
    // Contact details as given for this booking.
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone").notNull(),
    goal: text("goal").notNull(),
    notes: text("notes").notNull().default(""),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: text("status")
      .$type<"pending" | "confirmed" | "cancelled">()
      .notNull(),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** A late cancellation still uses up the session it was booked with. */
    creditConsumed: boolean("credit_consumed").notNull().default(false),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("bookings_starts_at_idx").on(table.startsAt),
    index("bookings_client_id_idx").on(table.clientId),
    index("bookings_purchase_id_idx").on(table.purchaseId),
    check(
      "bookings_status",
      sql`${table.status} in ('pending', 'confirmed', 'cancelled')`,
    ),
    check(
      "bookings_pending_has_hold",
      sql`${table.status} <> 'pending' or ${table.holdExpiresAt} is not null`,
    ),
    check(
      "bookings_ends_after_start",
      sql`${table.endsAt} > ${table.startsAt}`,
    ),
  ],
).enableRLS();

// subscriptions -------------------------------------------------------------
// Online coaching, one row per Stripe subscription, mirrored from its webhooks.
// Stripe doesn't deliver in order, so the row may exist before its client does,
// and `last_event_at` stops an older event overwriting a newer one. Access is
// decided by hasProgrammingAccess() in src/data/subscription-access.ts.
// RLS: a client may read its own rows; only the server connection writes.
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null until checkout.session.completed says whose it is. */
    clientId: uuid("client_id").references(() => clients.id),
    serviceId: text("service_id")
      .notNull()
      .references(() => services.id),
    stripeSubscriptionId: text("stripe_subscription_id").notNull().unique(),
    stripeCustomerId: text("stripe_customer_id").notNull(),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    /**
     * What Checkout charged for the first month, after any discount. Null until
     * checkout.session.completed, and on rows older than this column.
     */
    firstPaymentCents: integer("first_payment_cents"),
    /** As Stripe sends it. Not checked, so a new status can't block events. */
    status: text("status").notNull(),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    /**
     * The end of the last period paid for. Stripe opens the next period before
     * it collects, so this trails current_period_end while a payment is overdue.
     */
    paidThrough: timestamp("paid_through", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    /** When Stripe created the newest event applied. Null before the first. */
    lastEventAt: timestamp("last_event_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("subscriptions_client_id_idx").on(table.clientId),
    pgPolicy("subscriptions_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${table.clientId} in (select id from clients where user_id = (select auth.uid()))`,
    }),
  ],
).enableRLS();

// payment_refunds -----------------------------------------------------------
// What Stripe last said about refunds of a payment. Kept apart from purchases
// because a refund can be reported before the sale is. RLS on with no policies:
// server connection only.
export const paymentRefunds = pgTable(
  "payment_refunds",
  {
    stripePaymentIntentId: text("stripe_payment_intent_id").primaryKey(),
    fullyRefunded: boolean("fully_refunded").notNull(),
    /** In total, over every refund of the payment. */
    amountRefundedCents: integer("amount_refunded_cents").notNull(),
    /** When Stripe created the newest event applied. */
    lastEventAt: timestamp("last_event_at", { withTimezone: true }).notNull(),
  },
  () => [],
).enableRLS();

// stripe_events -------------------------------------------------------------
// Webhook events already applied, so a redelivery does nothing.
export const stripeEvents = pgTable(
  "stripe_events",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();
