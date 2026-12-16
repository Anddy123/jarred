import { defineConfig } from "drizzle-kit";

// Drizzle is the single source of truth for the schema. Generated SQL lands in
// supabase/migrations/ so `supabase db reset` replays it and RLS ships with
// each table. See 03-db-drizzle-supabase.md.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./supabase/migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  },
  // Keep RLS policies in the generated migrations.
  entities: {
    roles: {
      provider: "supabase",
    },
  },
});
