CREATE TABLE "promo_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"percent_off" integer,
	"amount_off_cents" integer,
	"max_redemptions" integer,
	"expires_at" timestamp with time zone,
	"status" text NOT NULL,
	"stripe_promotion_code_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_codes_stripe_promotion_code_id_unique" UNIQUE("stripe_promotion_code_id"),
	CONSTRAINT "promo_codes_status" CHECK ("promo_codes"."status" in ('creating', 'active', 'inactive')),
	CONSTRAINT "promo_codes_active_in_stripe" CHECK ("promo_codes"."status" <> 'active' or "promo_codes"."stripe_promotion_code_id" is not null),
	CONSTRAINT "promo_codes_one_discount" CHECK (num_nonnulls("promo_codes"."percent_off", "promo_codes"."amount_off_cents") = 1)
);
--> statement-breakpoint
ALTER TABLE "promo_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "promo_codes_code_in_use" ON "promo_codes" USING btree (upper("code")) WHERE "promo_codes"."status" <> 'inactive';