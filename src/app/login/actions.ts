"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { emailSchema } from "@/lib/auth/login-schema";
import { LOGIN_PATH } from "@/lib/auth/access";

export interface LoginState {
  ok: boolean;
  message: string;
  email?: string;
}

function siteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3000";
}

/**
 * Request a magic link (email OTP). Validates input with Zod at the boundary,
 * then asks Supabase to send the link. We don't reveal whether the email is a
 * known user (no account enumeration) — the message is the same either way.
 */
export async function requestMagicLink(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = emailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { ok: false, message: "Enter a valid email address." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${siteUrl()}/auth/confirm`,
    },
  });

  if (error) {
    return { ok: false, message: "Could not send the link. Try again." };
  }

  return {
    ok: true,
    email: parsed.data.email,
    message: "Check your email for a sign-in link.",
  };
}

/** End the session and return to the login page. */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(LOGIN_PATH);
}
