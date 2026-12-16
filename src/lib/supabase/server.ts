import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Server (anon) Supabase client bound to the request's cookies. Used in server
// components, server actions and route handlers to read the authenticated user
// and establish/refresh the session. A NEW client is created per request — never
// shared across requests. See 05-auth.md.
//
// Uses getAll/setAll (the get/set/remove triple is deprecated). setAll is wrapped
// in try/catch because it throws when called from a Server Component render; in
// that case proxy.ts has already refreshed the session cookies on the response.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component render — cookies are read-only
            // there. proxy.ts refreshes the session on every request, so this
            // is safe to ignore.
          }
        },
      },
    },
  );
}
