import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { newTestDbName, runUrl } from "../../../scripts/test-db.ts";
import { isLoopbackUrl } from "../../../src/lib/loopback.ts";

// One environment per `playwright test` run: its own database, coach account
// and Stripe stub. playwright.config.ts evaluates this first; the values are put
// in process.env, which the web server, global setup and the workers inherit.

// .env.local may point at the hosted project. Put local Supabase keys in
// .env.test.local, which wins; anything that isn't local is refused below.
for (const file of [".env.test.local", ".env.local"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // Not there: rely on the ambient environment.
  }
}

if (!isLoopbackUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)) {
  throw new Error(
    "E2E tests only run against local Supabase. Set NEXT_PUBLIC_SUPABASE_URL and its keys in .env.test.local.",
  );
}

export const port = Number(process.env.E2E_PORT ?? 3000);
export const baseURL = `http://localhost:${port}`;
export const stripeStubPort = port + 1000;

process.env.E2E_RUN ??= randomUUID().slice(0, 8);
process.env.E2E_DB ??= newTestDbName();
export const runId = process.env.E2E_RUN;
export const dbName = process.env.E2E_DB;

export const coachEmail = `coach-${runId}@example.com`;
export const clientEmail = `client-${runId}@example.com`;

Object.assign(process.env, {
  DATABASE_URL: runUrl(dbName),
  NEXT_PUBLIC_SITE_URL: baseURL,
  OWNER_EMAIL: coachEmail,
  STRIPE_SECRET_KEY: "sk_test_e2e",
  STRIPE_WEBHOOK_SECRET: "whsec_e2e",
  STRIPE_API_BASE_URL: `http://127.0.0.1:${stripeStubPort}`,
  // Empty, not unset, so .env.local can't fill them in: nothing is sent out.
  RESEND_API_KEY: "",
  NEXT_PUBLIC_SENTRY_DSN: "",
  SENTRY_AUTH_TOKEN: "",
});

const authFile = (who: string) =>
  join(process.cwd(), "playwright", ".auth", `${who}-${port}.json`);

/** For `test.use({ storageState })`. Written by global-setup. */
export const coachState = authFile("coach");
export const clientState = authFile("client");
