import { spawn } from "node:child_process";
import { startStripeStub } from "../tests/support/stripe-stub.ts";
import { createEphemeralDb, dropDb } from "./test-db.ts";

// Playwright's web server: a fresh seeded database, the Stripe stub, then a
// production build of the app wired to both. The environment comes from
// tests/e2e/support/env.ts; global-setup drops the database at the end.

function env(name: string): string {
  const value = process.env[name];
  if (!value)
    throw new Error(`${name} is not set. Start this with Playwright.`);
  return value;
}

function run(command: string): Promise<number> {
  return new Promise((resolve) => {
    spawn(command, { shell: true, stdio: "inherit" }).on("exit", (code) =>
      resolve(code ?? 1),
    );
  });
}

async function main(): Promise<number> {
  const dbName = env("E2E_DB");
  const siteUrl = env("NEXT_PUBLIC_SITE_URL");

  await createEphemeralDb(dbName);
  await startStripeStub({
    port: Number(new URL(env("STRIPE_API_BASE_URL")).port),
    webhookSecret: env("STRIPE_WEBHOOK_SECRET"),
    webhookUrl: `${siteUrl}/api/stripe/webhook`,
  });

  // The build prerenders pages from the database, so it needs this one.
  const code =
    (await run("pnpm build")) ||
    (await run(`pnpm start --port ${Number(new URL(siteUrl).port)}`));
  await dropDb(dbName);
  return code;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
