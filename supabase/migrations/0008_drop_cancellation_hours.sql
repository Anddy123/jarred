-- The late-cancel window is the "Late-cancel window" availability rule alone.
ALTER TABLE "site_content" DROP COLUMN "cancellation_hours";--> statement-breakpoint
-- Seeded copy that spelled out the hours now names the rule with {hours}, which
-- is filled in when shown. Copy the coach has rewritten is left alone.
UPDATE "site_content" SET "cancellation_policy" = 'Reschedule or cancel up to {hours} hours before. Later cancellations use the session.'
  WHERE "cancellation_policy" = 'Reschedule or cancel up to 24 hours before. Later cancellations use the session.';--> statement-breakpoint
UPDATE "site_content" SET "faqs" = replace("faqs"::text,
  'Reschedule or cancel from your portal up to 24 hours before. Later cancellations use the session.',
  'Reschedule or cancel from your portal up to {hours} hours before. Later cancellations use the session.')::jsonb;
