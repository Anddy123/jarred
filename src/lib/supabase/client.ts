"use client";

import { createBrowserClient } from "@supabase/ssr";

// Browser (anon) Supabase client for client components that trigger sign-in —
// e.g. the login form requesting a magic link. Uses the publishable/anon key
// only; never the service-role key. See 05-auth.md.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
