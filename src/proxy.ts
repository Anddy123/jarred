import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth/access";
import { ownerEmail } from "@/lib/auth/owner-email";

// Next.js 16 renamed `middleware` → `proxy` (file is `src/proxy.ts`, export
// named `proxy`, Node runtime by default — do NOT set `runtime`). This refreshes
// the Supabase session on every matched request by reading the user, which
// triggers setAll to write refreshed cookies onto the response. It also does a
// COARSE redirect for protected routes — but authz is re-checked in every
// layout and server action (proxy-excluded paths still reach actions via raw
// POST). See 02/05 in the impl notes.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  // Keeps a response that sets a session from being cached for someone else.
  const cacheHeaders = new Headers();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) {
            cacheHeaders.set(name, value);
          }
        },
      },
    },
  );

  // IMPORTANT: getUser() refreshes the token; don't run auth logic between
  // creating the client and this call.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const decision = decideAccess({
    path: request.nextUrl.pathname,
    email: user?.email ?? null,
    ownerEmail: ownerEmail(),
  });

  if (!decision.allow) {
    const url = request.nextUrl.clone();
    url.pathname = decision.redirectTo;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    // getUser() may have refreshed the session. The old token is spent, so the
    // browser needs the new cookies here too.
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    response = redirect;
  }
  cacheHeaders.forEach((value, name) => response.headers.set(name, value));

  return response;
}

// Matcher excludes Next internals, image optimizer, favicon, and the Stripe
// webhook (must never be gated or have its cookies touched). Mirrors
// shouldProcessPath in src/lib/auth/proxy-match.ts.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/stripe/webhook).*)"],
};
