import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/site-url";
import { CONFIRM_PATH } from "./access";

/**
 * Gives an email address portal access: makes its auth user if there isn't one
 * and returns a one-time sign-in link to put in an email to that address. Never
 * show the link to whoever typed the address in.
 */
export async function provisionSignIn(
  email: string,
): Promise<{ userId: string; url: string }> {
  const admin = createAdminClient().auth.admin;

  const created = await admin.createUser({ email, email_confirm: true });
  if (created.error && created.error.code !== "email_exists") {
    throw created.error;
  }

  const { data, error } = await admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error) throw error;

  const url = new URL(CONFIRM_PATH, siteUrl());
  url.searchParams.set("token_hash", data.properties.hashed_token);
  url.searchParams.set("type", "email");
  return { userId: data.user.id, url: url.toString() };
}
