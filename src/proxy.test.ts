import { NextRequest } from "next/server";
import { beforeEach, expect, test, vi } from "vitest";
import { proxy } from "./proxy";

// A session that Supabase refreshes while getUser() runs.
const auth = vi.hoisted(() => ({ email: null as string | null }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    {
      cookies,
    }: { cookies: { setAll: (list: unknown[], headers: object) => void } },
  ) => ({
    auth: {
      getUser: async () => {
        cookies.setAll(
          [
            {
              name: "sb-auth",
              value: "fresh",
              options: {
                path: "/",
                maxAge: 3600,
                httpOnly: true,
                sameSite: "lax",
              },
            },
          ],
          { "Cache-Control": "private, no-store" },
        );
        return { data: { user: { email: auth.email } } };
      },
    },
  }),
}));

beforeEach(() => {
  vi.stubEnv("OWNER_EMAIL", "coach@example.com");
  auth.email = "client@example.com";
});

const visit = (path: string) =>
  proxy(new NextRequest(`http://localhost:3000${path}`));

const freshCookie = {
  name: "sb-auth",
  value: "fresh",
  path: "/",
  maxAge: 3600,
  httpOnly: true,
  sameSite: "lax",
};

test("an allowed page carries the refreshed session", async () => {
  const response = await visit("/portal");
  expect(response.headers.get("location")).toBeNull();
  expect(response.cookies.get("sb-auth")).toMatchObject(freshCookie);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});

test("a redirect carries the refreshed session too", async () => {
  const response = await visit("/admin?tab=1");
  expect(response.headers.get("location")).toMatch(
    /^http:\/\/localhost:3000\//,
  );
  expect(response.headers.get("location")).not.toContain("/admin");
  expect(response.cookies.get("sb-auth")).toMatchObject(freshCookie);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});
