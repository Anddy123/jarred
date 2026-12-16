CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clients_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "clients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "clients_select_own" ON "clients" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "clients"."user_id");--> statement-breakpoint
CREATE POLICY "clients_insert_own" ON "clients" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.uid()) = "clients"."user_id");--> statement-breakpoint
CREATE POLICY "clients_update_own" ON "clients" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((select auth.uid()) = "clients"."user_id") WITH CHECK ((select auth.uid()) = "clients"."user_id");--> statement-breakpoint
CREATE POLICY "clients_delete_own" ON "clients" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((select auth.uid()) = "clients"."user_id");