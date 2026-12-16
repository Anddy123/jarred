interface CalendarEvent {
  title: string;
  location: string;
  startsAt: string;
  minutes: number;
}

const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");

const escapeText = (text: string) => text.replace(/[\\;,]/g, "\\$&");

export function downloadCalendarFile({
  title,
  location,
  startsAt,
  minutes,
}: CalendarEvent) {
  const start = new Date(startsAt);
  const end = new Date(start.getTime() + minutes * 60_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Trainer site//Booking//EN",
    "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeText(title)}`,
    `LOCATION:${escapeText(location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];

  const url = URL.createObjectURL(
    new Blob([lines.join("\r\n")], { type: "text/calendar" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "session.ics";
  link.click();
  URL.revokeObjectURL(url);
}
