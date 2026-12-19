import { request } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { baseURL } from "./env";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
).auth.admin;

/**
 * Signs `email` in through the app's real /auth/confirm route and saves the
 * cookies to `path`, for `test.use({ storageState: path })`. Creates the
 * Supabase user if needed. Local Supabase allows 30 of these per five minutes
 * across everything running, so sign in once and share the state.
 */
export async function saveSignedInState(
  email: string,
  path: string,
): Promise<string> {
  const created = await admin.createUser({ email, email_confirm: true });
  if (created.error && created.error.code !== "email_exists") {
    throw created.error;
  }
  const { data, error } = await admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error) throw error;

  const context = await request.newContext({ baseURL });
  const response = await context.get("/auth/confirm", {
    params: { token_hash: data.properties.hashed_token, type: "email" },
  });
  if (!/\/(admin|portal)/.test(response.url())) {
    throw new Error(`${email} was not signed in: ended at ${response.url()}`);
  }
  await context.storageState({ path });
  await context.dispose();
  return data.user.id;
}

export async function deleteUser(id: string): Promise<void> {
  await admin.deleteUser(id);
}
