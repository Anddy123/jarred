const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  // "$95", but "$79.50" rather than "$79.5".
  trailingZeroDisplay: "stripIfInteger",
});

export function formatPrice(cents: number) {
  return dollars.format(cents / 100);
}

export function perSessionCents(service: {
  priceCents: number;
  sessions: number;
}) {
  return Math.round(service.priceCents / Math.max(service.sessions, 1));
}

/**
 * "19.99" → 1999, read digit by digit so floating point can't turn it into
 * 1998.9999…. NaN for anything that isn't a dollar amount with at most two
 * decimals, which the server's integer check then rejects.
 */
export function dollarsToCents(text: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return Number.NaN;
  const [, whole, fraction = ""] = match;
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
