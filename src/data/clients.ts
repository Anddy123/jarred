import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema, type Db, type Tx } from "@/db";

export interface ClientRecord {
  id: string;
  /** The Supabase auth user, once provisioned or signed in. */
  userId: string | null;
  email: string;
  name: string | null;
  phone: string | null;
}

const { clients } = schema;

const columns = {
  id: clients.id,
  userId: clients.userId,
  email: clients.email,
  name: clients.name,
  phone: clients.phone,
};

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const emailIs = (email: string) =>
  eq(sql`lower(${clients.email})`, normalizeEmail(email));

/**
 * The client for a paying guest, created or matched by email. Details already on
 * file win: whoever pays only claims this email, they haven't proved it.
 */
export async function upsertClientForContact(
  db: Db | Tx,
  contact: { email: string; name: string; phone: string },
): Promise<ClientRecord> {
  await db
    .insert(clients)
    .values({ ...contact, email: normalizeEmail(contact.email) })
    .onConflictDoNothing();
  const [row] = await db
    .update(clients)
    .set({
      name: sql`coalesce(${clients.name}, ${contact.name})`,
      phone: sql`coalesce(${clients.phone}, ${contact.phone})`,
    })
    .where(emailIs(contact.email))
    .returning(columns);
  return row;
}

/** Ties a client to the auth user provisioned for it. Never replaces a link. */
export async function linkClientToUser(
  clientId: string,
  userId: string,
): Promise<void> {
  await getDb()
    .update(clients)
    .set({ userId })
    .where(and(eq(clients.id, clientId), isNull(clients.userId)));
}

/**
 * The client row for a signed-in user, created on first sign-in. A guest who has
 * already paid is matched by email. Only call this with an email Supabase has
 * just verified: the match hands over that person's bookings.
 */
export async function ensureClientForUser(user: {
  id: string;
  email: string;
  name?: string | null;
}): Promise<ClientRecord> {
  return getDb().transaction(async (tx) => {
    const [linked] = await tx
      .select(columns)
      .from(clients)
      .where(eq(clients.userId, user.id));
    if (linked) return linked;

    await tx
      .insert(clients)
      .values({
        userId: user.id,
        email: normalizeEmail(user.email),
        name: user.name ?? null,
      })
      .onConflictDoNothing();
    // Also covers an auth user that was deleted and made again: same verified
    // email, new id.
    const [row] = await tx
      .update(clients)
      .set({ userId: user.id })
      .where(emailIs(user.email))
      .returning(columns);
    return row;
  });
}

/** The client row for an auth user, or null if none exists yet. */
export async function getClientByUserId(
  userId: string,
): Promise<ClientRecord | null> {
  const [row] = await getDb()
    .select(columns)
    .from(clients)
    .where(eq(clients.userId, userId))
    .limit(1);
  return row ?? null;
}

/**
 * The signed-in user's client row, made (or matched by their verified email)
 * if they somehow have none yet, so the portal never runs without one. Null
 * only for a user with no email to match on.
 */
export async function clientForSessionUser(user: {
  id: string;
  email: string | null;
}): Promise<ClientRecord | null> {
  const linked = await getClientByUserId(user.id);
  if (linked || !user.email) return linked;
  return ensureClientForUser({ id: user.id, email: user.email });
}
