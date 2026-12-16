const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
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
