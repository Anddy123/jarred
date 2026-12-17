import { expect, test } from "vitest";
import { buildCalendarFile } from "./calendar-file";

// RFC 5545 §3.3.11: TEXT values escape backslash, semicolon, comma and newline,
// backslash first so the escapes added for the others aren't doubled.

const line = (file: string, name: string) =>
  file.split("\r\n").find((entry) => entry.startsWith(`${name}:`));

const event = (title: string, location = "Gym") =>
  buildCalendarFile({
    uid: "b1",
    title,
    location,
    startsAt: "2026-12-15T13:00:00.000Z",
    minutes: 60,
  });

test("escapes backslashes, semicolons, commas and newlines in text", () => {
  expect(line(event("A\\B; C, D\nE"), "SUMMARY")).toBe(
    "SUMMARY:A\\\\B\\; C\\, D\\nE",
  );
  expect(line(event("x", "Iron Yard, Arcadia\r\nSuite 2"), "LOCATION")).toBe(
    "LOCATION:Iron Yard\\, Arcadia\\nSuite 2",
  );
});

test("a backslash before a comma is not read back as an escaped comma", () => {
  expect(line(event("C:\\,"), "SUMMARY")).toBe("SUMMARY:C:\\\\\\,");
});

test("times are UTC and the event runs for its minutes", () => {
  const file = event("Session");
  expect(line(file, "DTSTART")).toBe("DTSTART:20261215T130000Z");
  expect(line(file, "DTEND")).toBe("DTEND:20261215T140000Z");
});
