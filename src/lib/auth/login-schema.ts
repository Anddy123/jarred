import { z } from "zod";
import { ADMIN_PREFIX, isOwnerEmail, PORTAL_PREFIX } from "./access";

// Strict boundary schema for the magic-link request. Normalizes the email so
// the owner check and Supabase both see a canonical value.
export const emailSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .max(254)
    .toLowerCase()
    .pipe(z.email()),
});

export type EmailInput = z.infer<typeof emailSchema>;

/** Where a freshly-confirmed user should land: owner → admin, else portal. */
export function confirmRedirectTarget(
  email: string | null | undefined,
  ownerEmail: string | null | undefined,
): typeof ADMIN_PREFIX | typeof PORTAL_PREFIX {
  return isOwnerEmail(email, ownerEmail) ? ADMIN_PREFIX : PORTAL_PREFIX;
}
