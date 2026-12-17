import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// The one service-role Supabase client. It bypasses RLS entirely, so it is only
// for trusted server-side work: Storage writes, auth admin calls (client
// provisioning). The `server-only` import makes a client bundle that pulls
// this in fail to build, so the secret never reaches the browser. See 05-auth.md.
//
// Created lazily and cached so each request doesn't open a fresh client.

let cached: SupabaseClient | undefined;

export function getSupabaseAdmin(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
  if (!serviceRoleKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");

  cached = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

export const COACH_PHOTOS_BUCKET = "coach-photos";
