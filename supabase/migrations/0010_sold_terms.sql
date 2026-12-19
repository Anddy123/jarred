ALTER TABLE "purchases" ADD COLUMN "minutes" integer;--> statement-breakpoint
-- The session booked at checkout has the length that was sold. The service may
-- have been edited since, so it is only the fallback.
UPDATE "purchases" SET "minutes" = coalesce(
	(SELECT (extract(epoch FROM "bookings"."ends_at" - "bookings"."starts_at") / 60)::integer
		FROM "bookings"
		WHERE "bookings"."stripe_checkout_session_id" = "purchases"."stripe_checkout_session_id"),
	(SELECT "services"."minutes" FROM "services" WHERE "services"."id" = "purchases"."service_id")
);--> statement-breakpoint
ALTER TABLE "purchases" ALTER COLUMN "minutes" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "first_payment_cents" integer;