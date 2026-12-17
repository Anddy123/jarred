// Coach-written copy names the late-cancel window as {hours}, so the number on
// the site always matches the "Late-cancel window" availability rule.

export const HOURS_PLACEHOLDER = "{hours}";

export function fillCancellationHours(text: string, hours: number): string {
  return text.replaceAll(HOURS_PLACEHOLDER, String(hours));
}

// The pack expiry note names the expiry as {days}, so it always matches the
// packs on sale. It is hidden when no pack on sale expires.
export const DAYS_PLACEHOLDER = "{days}";

export function fillPackExpiry(
  note: string,
  expiryDays: readonly number[],
): string | null {
  const days = expiryDays.filter((expiry) => expiry > 0);
  if (days.length === 0) return null;
  const shortest = Math.min(...days);
  const longest = Math.max(...days);
  const range = shortest === longest ? `${shortest}` : `${shortest}–${longest}`;
  return note.replaceAll(DAYS_PLACEHOLDER, range);
}
