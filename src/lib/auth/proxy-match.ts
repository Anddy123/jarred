// Which request paths the proxy should run session refresh / coarse auth on.
// Kept as a pure predicate so it can be unit-tested and so proxy.ts and its
// `config.matcher` stay in sync. The webhook is excluded because it must not be
// gated and its cookies must not be mutated. See 02/05 in the impl notes.

const SKIP_PREFIXES = ["/_next/static", "/_next/image"];
const SKIP_EXACT = ["/favicon.ico", "/api/stripe/webhook"];

export function shouldProcessPath(pathname: string): boolean {
  if (SKIP_EXACT.includes(pathname)) return false;
  return !SKIP_PREFIXES.some((p) => pathname.startsWith(p));
}
