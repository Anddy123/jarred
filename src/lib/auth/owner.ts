import "server-only";
import { getSessionUser } from "./session";

// Owner gate for admin WRITE actions: throws NotOwnerError so the server action
// can surface a failed result (distinct from session.ts's requireOwner, which
// redirects and is used by the /admin layout + pages). As of #2 this reads the
// real Supabase session. The owner email is config/env, not a table
// (see 03-db-drizzle-supabase.md).

export class NotOwnerError extends Error {
  constructor(message = "Not authorized") {
    super(message);
    this.name = "NotOwnerError";
  }
}

function ownerEmail(): string {
  const email = process.env.OWNER_EMAIL;
  if (!email) {
    throw new Error("OWNER_EMAIL is not set");
  }
  return email.trim().toLowerCase();
}

// The authenticated user's email, or null when signed out. Fails closed: any
// error reading the session is treated as "not signed in".
export async function getCurrentUserEmail(): Promise<string | null> {
  const user = await getSessionUser();
  return user?.email ?? null;
}

// Throws unless the current caller is the configured owner. Callers (server
// actions) should let the throw surface as a failed result.
export async function requireOwner(): Promise<void> {
  const current = (await getCurrentUserEmail())?.trim().toLowerCase();
  if (!current || current !== ownerEmail()) {
    throw new NotOwnerError();
  }
}
