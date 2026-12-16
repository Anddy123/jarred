import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Service-role Supabase client. Bypasses RLS entirely — used only for trusted
// server-side writes (webhook client provisioning, admin writes). NEVER import
// this into anything client-reachable. The `server-only` import makes a client
// bundle that pulls this in fail to build. See 05-auth.md.
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}
