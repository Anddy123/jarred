import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { confirmRedirectTarget } from "@/lib/auth/login-schema";
import { isOwnerEmail, LOGIN_PATH } from "@/lib/auth/access";
import { ensureClientForUser } from "@/data/clients";
import { ownerEmail } from "@/lib/auth/owner-email";
import { siteUrl } from "@/lib/site-url";

const tokenHashSchema = z.object({
  token_hash: z.string().min(1).max(512),
  type: z.enum(["email", "magiclink", "signup"]),
});
const codeSchema = z.object({ code: z.string().min(1).max(512) });

// Magic-link callback. A link carries one of:
//  - token_hash + type: our own emails and the template in supabase/templates.
//    Works in any browser.
//  - code: Supabase's default email template. PKCE, so it only works in the
//    browser that asked for the link.
// Either one establishes the cookie session, then owner → /admin, client →
// /portal.
export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  // Behind a host's proxy, request.url is the server's own address (localhost).
  const redirectTo = (path: string) =>
    NextResponse.redirect(new URL(path, siteUrl()));

  const supabase = await createClient();
  const token = tokenHashSchema.safeParse(params);
  const code = codeSchema.safeParse(params);
  const result = token.success
    ? await supabase.auth.verifyOtp(token.data)
    : code.success
      ? await supabase.auth.exchangeCodeForSession(code.data.code)
      : null;
  if (!result || result.error || !result.data.user)
    return redirectTo(LOGIN_PATH);

  // Link this auth user to a clients row on first sign-in (idempotent). The
  // owner/coach is config, not a client, so skip provisioning for them.
  const { id, email } = result.data.user;
  if (email && !isOwnerEmail(email, ownerEmail())) {
    await ensureClientForUser({ id, email });
  }

  return redirectTo(confirmRedirectTarget(email, ownerEmail()));
}
