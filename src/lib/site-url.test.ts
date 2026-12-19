import { afterEach, expect, test, vi } from "vitest";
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

afterEach(() => vi.unstubAllEnvs());

test("falls back to Render's address, but a configured one wins", () => {
  vi.stubEnv("RENDER_EXTERNAL_URL", "https://demo.onrender.com");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
  expect(siteUrl()).toBe("https://demo.onrender.com");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "example.com");
  expect(siteUrl()).toBe("https://example.com");
});
