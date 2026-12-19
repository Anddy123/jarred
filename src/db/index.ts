import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// The connection is created lazily on first use and keyed by DATABASE_URL, so
// integration tests can point `process.env.DATABASE_URL` at an ephemeral
// per-run database before the first query runs. See 03-db-drizzle-supabase.md.
export type Db = ReturnType<typeof drizzle<typeof schema>>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

let cached: { url: string; client: postgres.Sql; db: Db } | undefined;

function getUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  return url;
}

export function getDb(): Db {
  const url = getUrl();
  if (cached && cached.url === url) {
    return cached.db;
  }
  // If the URL changed (e.g. a test pointed us at a new ephemeral DB), close
  // the previous pool so we don't leak connections across runs.
  if (cached) {
    void cached.client.end({ timeout: 5 });
  }
  const client = postgres(url, {
    // Supabase's small plans allow about 15 connections through the session
    // pooler, and two servers overlap during a deploy.
    max: 5,
    idle_timeout: 30,
    // The transaction pooler (port 6543) can't keep prepared statements.
    prepare: new URL(url).port !== "6543",
  });
  const db = drizzle(client, { schema });
  cached = { url, client, db };
  return db;
}

export { schema };
