import "server-only";
import { isOwnerEmail } from "./owner";

// Owner-gate for admin server actions.
//
// SEAM for #2 (auth): `getCurrentUserEmail()` is the single place that knows
// how to read the signed-in user. Until #2's Supabase auth helper exists in
// this base, there is no session to read, so we fall back to the configured
// OWNER_EMAIL — i.e. the gate currently trusts the deployment to be the owner.
// #2 should replace the body of `getCurrentUserEmail()` with a real session
// lookup (createServerClient(...).auth.getUser()) and otherwise leave this
// gate untouched. Do NOT reimplement full auth here.
//
// TODO(#2): read the authenticated user's email from the Supabase session.

export class NotOwnerError extends Error {
  constructor() {
    super("This action is restricted to the site owner.");
    this.name = "NotOwnerError";
  }
}

export async function getCurrentUserEmail(): Promise<string | null> {
  // #2 replaces this with the real session email.
  return process.env.OWNER_EMAIL ?? null;
}

export async function requireOwner(): Promise<void> {
  const email = await getCurrentUserEmail();
  if (!isOwnerEmail(email, process.env.OWNER_EMAIL)) {
    throw new NotOwnerError();
  }
}
