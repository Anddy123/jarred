-- The old rows were demo text ("1 free session") that no checkout ever honoured.
-- 0006 creates the table again with columns Stripe understands.
DROP TABLE "promo_codes" CASCADE;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_archived_not_live" CHECK ("services"."archived_at" is null or not "services"."live");