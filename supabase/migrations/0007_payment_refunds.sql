CREATE TABLE "payment_refunds" (
	"stripe_payment_intent_id" text PRIMARY KEY NOT NULL,
	"fully_refunded" boolean NOT NULL,
	"amount_refunded_cents" integer NOT NULL,
	"last_event_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_refunds" ENABLE ROW LEVEL SECURITY;