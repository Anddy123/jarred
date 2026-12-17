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
