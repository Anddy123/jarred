import { beforeEach, expect, test, vi } from "vitest";
import { GET } from "./route";

const verifyOtp = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { verifyOtp } }),
}));
vi.mock("@/data/clients", () => ({ ensureClientForUser: async () => {} }));

beforeEach(() => {
  vi.stubEnv("OWNER_EMAIL", "coach@example.com");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://trainer.example.com");
});

// What a server behind a proxy sees, whatever address the visitor used.
const open = (query: string) =>
  GET(new Request(`https://localhost:10000/auth/confirm${query}`));

test.each([
  ["client@example.com", "/portal"],
  ["coach@example.com", "/admin"],
])("%s lands on the public site's %s", async (email, path) => {
  verifyOtp.mockResolvedValue({
    data: { user: { id: "user-1", email } },
    error: null,
  });
  const response = await open("?token_hash=abc&type=email");
  expect(response.headers.get("location")).toBe(
    `https://trainer.example.com${path}`,
  );
});

test("a bad link goes to the public site's login page", async () => {
  const response = await open("");
  expect(response.headers.get("location")).toBe(
    "https://trainer.example.com/login",
  );
});
