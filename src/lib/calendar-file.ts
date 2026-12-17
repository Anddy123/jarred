export interface CalendarEvent {
  /** Stable per booking, so re-importing updates the event. */
  uid: string;
  title: string;
  location: string;
  startsAt: string;
  minutes: number;
}

const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");

// RFC 5545 TEXT: backslash, semicolon and comma get a backslash (in one pass,
// so a backslash is escaped before any escape is added), newlines become \n.
const escapeText = (text: string) =>
  text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** An .ics file with one session in it. */
export function buildCalendarFile({
  uid,
  title,
  location,
  startsAt,
  minutes,
}: CalendarEvent): string {
  const start = new Date(startsAt);
  const end = new Date(start.getTime() + minutes * 60_000);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Trainer site//Booking//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeText(title)}`,
    `LOCATION:${escapeText(location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
