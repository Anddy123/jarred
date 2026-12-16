import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema.ts";
import { seedDatabase } from "./seed.ts";

// Per-run ephemeral test databases, so parallel worktrees never collide.
// Each run: create test_<uuid> on the shared local Postgres, apply the single
// migration + seed, point DATABASE_URL at it, drop it on teardown.
// See 03-db-drizzle-supabase.md.

const BASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

// A plain `CREATE DATABASE` has no Supabase `auth` schema, so migrations that
// reference auth.uid()/auth.jwt() (e.g. the clients RLS policies, #2) can't be
// applied. Install a minimal GoTrue-compatible shim first: auth.uid() reads the
// uuid from the `request.jwt.claims` GUC exactly like Supabase's real function,
// so RLS behaves identically under test. See 03/05 in the impl notes.
const AUTH_SHIM = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid
    $$;
  CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb
    LANGUAGE sql STABLE AS $$
      SELECT coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb
    $$;
`;

function orderedMigrations(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

function adminUrl(): string {
  // Connect to the maintenance DB to run CREATE/DROP DATABASE.
  const url = new URL(BASE_URL);
  url.pathname = "/postgres";
  return url.toString();
}

function runUrl(dbName: string): string {
  const url = new URL(BASE_URL);
  url.pathname = `/${dbName}`;
  return url.toString();
}

export interface EphemeralDb {
  name: string;
  url: string;
  drop: () => Promise<void>;
}

export async function createEphemeralDb(): Promise<EphemeralDb> {
  const name = `test_${randomUUID().replace(/-/g, "")}`;
  const admin = postgres(adminUrl(), { max: 1 });
  try {
    await admin.unsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.end();
  }

  const url = runUrl(name);
  const client = postgres(url, { max: 1 });
  const db = drizzle(client, { schema });
  try {
    await client.unsafe(AUTH_SHIM);
    // Apply every migration in order. Drizzle emits statements separated by a
    // breakpoint marker; strip it so each file applies as one batch and RLS
    // ships with each table exactly as the migration reads.
    for (const name of orderedMigrations()) {
      const sql = readFileSync(join(MIGRATIONS_DIR, name), "utf8").replace(
        /--> statement-breakpoint/g,
        "",
      );
      await client.unsafe(sql);
    }
    await seedDatabase(db);
  } finally {
    await client.end();
  }

  return {
    name,
    url,
    drop: async () => {
      const dropAdmin = postgres(adminUrl(), { max: 1 });
      try {
        await dropAdmin.unsafe(
          `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`,
        );
      } finally {
        await dropAdmin.end();
      }
    },
  };
}
