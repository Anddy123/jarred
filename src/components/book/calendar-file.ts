import { buildCalendarFile, type CalendarEvent } from "@/lib/calendar-file";

export function downloadCalendarFile(event: CalendarEvent) {
  const url = URL.createObjectURL(
    new Blob([buildCalendarFile(event)], { type: "text/calendar" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "session.ics";
  link.click();
  URL.revokeObjectURL(url);
}
