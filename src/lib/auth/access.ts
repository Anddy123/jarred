// Pure authorization logic shared by proxy.ts, the protected layouts, and the
// server actions. No Supabase/DB/cookie access lives here so it stays unit
// testable and so every call site makes the same decision (defense in depth —
// see 02/05 in the impl notes: actions are raw-POST reachable and must re-check).

/** True when `email` is the single configured owner, case/whitespace-insensitive. */
export function isOwnerEmail(
  email: string | null | undefined,
  ownerEmail: string | null | undefined,
): boolean {
  if (!email || !ownerEmail) return false;
  return email.trim().toLowerCase() === ownerEmail.trim().toLowerCase();
}

/** Routes gated by authentication. Everything else is public. */
export const PORTAL_PREFIX = "/portal";
export const ADMIN_PREFIX = "/admin";
export const LOGIN_PATH = "/login";
export const CONFIRM_PATH = "/auth/confirm";

export type AccessDecision =
  { allow: true } | { allow: false; redirectTo: string };

export interface AccessInput {
  path: string;
  /** The authenticated user's email, or null when signed out. */
  email: string | null | undefined;
  ownerEmail: string | null | undefined;
}

function isUnder(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Decide whether a request to `path` is allowed for the given user.
 * - /admin/*  → owner only; signed-out → /login, wrong user → /portal.
 * - /portal/* → any authenticated client; signed-out → /login, owner → /admin.
 * - anything else → always allowed.
 */
export function decideAccess({
  path,
  email,
  ownerEmail,
}: AccessInput): AccessDecision {
  if (isUnder(path, ADMIN_PREFIX)) {
    if (!email) return { allow: false, redirectTo: LOGIN_PATH };
    if (!isOwnerEmail(email, ownerEmail)) {
      return { allow: false, redirectTo: PORTAL_PREFIX };
    }
    return { allow: true };
  }

  if (isUnder(path, PORTAL_PREFIX)) {
    if (!email) return { allow: false, redirectTo: LOGIN_PATH };
    // The coach is config, not a client: their home is the admin area.
    if (isOwnerEmail(email, ownerEmail)) {
      return { allow: false, redirectTo: ADMIN_PREFIX };
    }
    return { allow: true };
  }

  return { allow: true };
}
