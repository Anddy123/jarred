// Tags on the cached public reads in queries.ts. Every write that changes one of
// these tables must call updateTag() with the matching tag, or the static pages
// keep serving the old rows until cacheLife expires.
export const CACHE_TAGS = {
  services: "services",
  promoCodes: "promo-codes",
  content: "site-content",
  availability: "availability",
} as const;
