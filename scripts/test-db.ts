import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema.ts";
import { isLoopbackUrl } from "../src/lib/loopback.ts";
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

// A plain `CREATE DATABASE` lacks the Supabase-managed `auth` and `storage`
// schemas, so migrations that reference auth.uid()/auth.jwt() (clients RLS, #2)
// or storage.buckets/storage.objects (coach-photos bucket, #11) can't be applied
// against it. Install a minimal shim first so every migration replays faithfully:
//  - auth.uid() reads the uuid from `request.jwt.claims` exactly like GoTrue's,
//    so RLS behaves identically under test.
//  - storage.buckets/objects mirror the columns our migrations touch, enough for
//    the bucket row + public-read policy to apply (object bytes live in the real
//    local Storage service, which those suites hit directly — not here).
const SUPABASE_SHIM = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid
    $$;
  CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb
    LANGUAGE sql STABLE AS $$
      SELECT coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb
    $$;

  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE TABLE IF NOT EXISTS storage.buckets (
    id text PRIMARY KEY,
    name text NOT NULL,
    public boolean DEFAULT false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  CREATE TABLE IF NOT EXISTS storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text REFERENCES storage.buckets (id),
    name text
  );
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
`;

function orderedMigrations(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

// DATABASE_URL may point at a hosted project, so never create databases there.
if (!isLoopbackUrl(BASE_URL)) {
  throw new Error("Test databases are only created on a local Postgres");
}

function adminUrl(): string {
  // Connect to the maintenance DB to run CREATE/DROP DATABASE.
  const url = new URL(BASE_URL);
  url.pathname = "/postgres";
  return url.toString();
}

export function runUrl(dbName: string): string {
  const url = new URL(BASE_URL);
  url.pathname = `/${dbName}`;
  return url.toString();
}

export interface EphemeralDb {
  name: string;
  url: string;
  drop: () => Promise<void>;
}

export const newTestDbName = () => `test_${randomUUID().replace(/-/g, "")}`;

export async function createEphemeralDb(
  name = newTestDbName(),
): Promise<EphemeralDb> {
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
    await client.unsafe(SUPABASE_SHIM);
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

  return { name, url, drop: () => dropDb(name) };
}

export async function dropDb(name: string): Promise<void> {
  const admin = postgres(adminUrl(), { max: 1 });
  try {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  } finally {
    await admin.end();
  }
}
