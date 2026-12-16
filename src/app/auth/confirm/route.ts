import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { confirmRedirectTarget } from "@/lib/auth/login-schema";
import { isOwnerEmail, LOGIN_PATH } from "@/lib/auth/access";
import { ensureClientForUser } from "@/data/clients";

// Magic-link callback. Supabase sends the user here with a token_hash + type;
// verifyOtp establishes the cookie session (via the server client's setAll),
// then we route owner → /admin, client → /portal. See 05-auth.md.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL(LOGIN_PATH, url.origin));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    type,
    token_hash: tokenHash,
  });

  if (error || !data.user) {
    return NextResponse.redirect(new URL(LOGIN_PATH, url.origin));
  }

  // Link this auth user to a clients row on first sign-in (idempotent). The
  // owner/coach is config, not a client, so skip provisioning for them.
  const email = data.user.email;
  if (email && !isOwnerEmail(email, process.env.OWNER_EMAIL)) {
    await ensureClientForUser({ id: data.user.id, email });
  }

  const target = confirmRedirectTarget(email, process.env.OWNER_EMAIL);
  return NextResponse.redirect(new URL(target, url.origin));
}
