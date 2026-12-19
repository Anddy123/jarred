/** True only for this machine. Guards test tooling against hosted services. */
export function isLoopbackUrl(value: string | undefined): boolean {
  if (!value || !URL.canParse(value)) return false;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname);
}
