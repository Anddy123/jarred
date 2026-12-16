import "server-only";

// Owner gate for admin writes.
//
// TODO(#2): once the auth ticket (#2) is merged, replace the body of
// `getCurrentUserEmail` with its Supabase-session helper (read the signed-in
// user from the request) and keep this module as the single owner-check seam.
// Until then we gate writes behind the configured OWNER_EMAIL and a
// placeholder session read, so the server action never writes for an
// anonymous or non-owner caller. The owner email is config/env, not a table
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

// Seam for #2: the authenticated user's email, or null when signed out.
// #2 swaps this for a real Supabase session read.
export async function getCurrentUserEmail(): Promise<string | null> {
  // No auth wired yet (#2 pending): treat every caller as signed out so the
  // owner check fails closed. #2 replaces this with the real session read.
  return null;
}

// Throws unless the current caller is the configured owner. Callers (server
// actions) should let the throw surface as a failed result.
export async function requireOwner(): Promise<void> {
  const current = (await getCurrentUserEmail())?.trim().toLowerCase();
  if (!current || current !== ownerEmail()) {
    throw new NotOwnerError();
  }
}
