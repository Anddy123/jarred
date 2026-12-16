import "server-only";

import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

export interface ClientRecord {
  id: string;
  userId: string;
  email: string;
  name: string | null;
}

/**
 * Link a Supabase auth user to a `clients` row, creating it on first sign-in and
 * matching it on every subsequent one (idempotent, keyed by the auth user id).
 * Runs through the service-role connection, so it provisions the row regardless
 * of RLS. Satisfies "a client record is linked to its Supabase auth user" (#2).
 */
export async function ensureClientForUser(user: {
  id: string;
  email: string;
  name?: string | null;
}): Promise<ClientRecord> {
  const db = getDb();
  const [row] = await db
    .insert(schema.clients)
    .values({ userId: user.id, email: user.email, name: user.name ?? null })
    .onConflictDoUpdate({
      target: schema.clients.userId,
      set: { email: user.email },
    })
    .returning();

  return {
    id: row.id,
    userId: row.userId,
    email: row.email,
    name: row.name,
  };
}

/** The client row for an auth user, or null if none exists yet. */
export async function getClientByUserId(
  userId: string,
): Promise<ClientRecord | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(schema.clients)
    .where(eq(schema.clients.userId, userId))
    .limit(1);
  if (!row) return null;
  return { id: row.id, userId: row.userId, email: row.email, name: row.name };
}
