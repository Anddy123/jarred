import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ADMIN_PREFIX,
  isOwnerEmail,
  LOGIN_PATH,
  PORTAL_PREFIX,
} from "./access";
import { ownerEmail } from "./owner-email";

export interface SessionUser {
  id: string;
  email: string | null;
  isOwner: boolean;
}

/** The authenticated Supabase user for the current request, or null. */
export async function getSessionUser(): Promise<SessionUser | null> {
  // Supabase checks the token against the clock, so keep it out of prerenders.
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return {
    id: user.id,
    email: user.email ?? null,
    isOwner: isOwnerEmail(user.email, ownerEmail()),
  };
}

/**
 * Require an authenticated client: signed-out → login, the owner → admin.
 * Use at the top of /portal server components/actions — defense in depth, since
 * the proxy matcher can be bypassed by raw POSTs to actions (see 02).
 */
export async function requireClient(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(LOGIN_PATH);
  // The coach is config, not a client: their home is the admin area.
  if (user.isOwner) redirect(ADMIN_PREFIX);
  return user;
}

/** Require the single owner or redirect. Use at the top of /admin. */
export async function requireOwner(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(LOGIN_PATH);
  if (!user.isOwner) redirect(PORTAL_PREFIX);
  return user;
}

export { ADMIN_PREFIX, PORTAL_PREFIX, LOGIN_PATH };
