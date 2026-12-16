CREATE TABLE "availability" (
	"id" text PRIMARY KEY NOT NULL,
	"days" jsonb NOT NULL,
	"rules" jsonb NOT NULL,
	"slot_times" jsonb NOT NULL,
	"booked_slots" jsonb NOT NULL,
	"minimum_notice_hours" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "availability" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "promo_codes" (
	"code" text PRIMARY KEY NOT NULL,
	"discount" text NOT NULL,
	"uses" text NOT NULL,
	"expires" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "promo_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "services" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"price_cents" integer NOT NULL,
	"sessions" integer NOT NULL,
	"minutes" integer NOT NULL,
	"expiry_days" integer NOT NULL,
	"badge" text NOT NULL,
	"description" text NOT NULL,
	"live" boolean NOT NULL,
	"sold_30d" integer NOT NULL,
	"booking" jsonb NOT NULL,
	"pricing" jsonb,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "site_content" (
	"id" text PRIMARY KEY NOT NULL,
	"brand" text NOT NULL,
	"hero" jsonb NOT NULL,
	"stats" jsonb NOT NULL,
	"coach" jsonb NOT NULL,
	"gym_name" text NOT NULL,
	"gym_area" text NOT NULL,
	"instagram" text NOT NULL,
	"location" text NOT NULL,
	"cancellation_hours" integer NOT NULL,
	"cancellation_policy" text NOT NULL,
	"faqs" jsonb NOT NULL,
	"published" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_content" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "testimonials" (
	"id" text PRIMARY KEY NOT NULL,
	"result" text NOT NULL,
	"quote" text NOT NULL,
	"attribution" text NOT NULL,
	"photo_url" text,
	"published" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "testimonials" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "time_off" (
	"id" text PRIMARY KEY NOT NULL,
	"dates" text NOT NULL,
	"reason" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "time_off" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "availability_public_read" ON "availability" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "services_public_read_live" ON "services" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (live = true);--> statement-breakpoint
CREATE POLICY "site_content_public_read_published" ON "site_content" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (published = true);--> statement-breakpoint
CREATE POLICY "testimonials_public_read_published" ON "testimonials" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (published = true);--> statement-breakpoint
CREATE POLICY "time_off_public_read" ON "time_off" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);