import { expect, test } from "vitest";
import { siteUrl } from "./site-url";

test.each([
  ["example.com", "https://example.com"],
  ["https://example.com/", "https://example.com"],
  [" www.example.com/ ", "https://www.example.com"],
  ["localhost:3103", "http://localhost:3103"],
  ["http://127.0.0.1:3000", "http://127.0.0.1:3000"],
  ["", "http://localhost:3000"],
])("%s becomes %s", (value, expected) => {
  expect(siteUrl(value)).toBe(expected);
});
