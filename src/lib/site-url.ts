/**
 * The site's own origin, for links that leave the app (emails, Stripe, auth).
 * NEXT_PUBLIC_SITE_URL is often entered as a bare host, so add the scheme. Until
 * there is a custom domain it can stay unset: Render provides its own address.
 */
export function siteUrl(
  value = process.env.NEXT_PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL,
): string {
  const text = value?.trim();
  if (!text) return "http://localhost:3000";
  if (/^https?:\/\//i.test(text)) return new URL(text).origin;
  const local = /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(text);
  return new URL(`${local ? "http" : "https"}://${text}`).origin;
}
