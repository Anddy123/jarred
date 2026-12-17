// Coach-written copy names the late-cancel window as {hours}, so the number on
// the site always matches the "Late-cancel window" availability rule.

export const HOURS_PLACEHOLDER = "{hours}";

export function fillCancellationHours(text: string, hours: number): string {
  return text.replaceAll(HOURS_PLACEHOLDER, String(hours));
}
