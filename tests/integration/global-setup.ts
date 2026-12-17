import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createEphemeralDb, type EphemeralDb } from "../../scripts/test-db.ts";
import { isLoopbackUrl } from "../../src/lib/loopback.ts";

// Vitest global setup: stand up one ephemeral DB for the whole integration
// run, expose its URL via DATABASE_URL (and a provide() value), drop it after.

let ephemeral: EphemeralDb | undefined;

// Load .env.local so integration suites that talk to the local Supabase
// Storage service (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) have
// their credentials. DATABASE_URL is overridden below to the ephemeral DB.
function loadEnvLocal() {
  try {
    const text = readFileSync(join(process.cwd(), ".env.local"), "utf8");
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const value = line.slice(eq + 1).trim();
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // No .env.local — rely on the ambient environment.
  }
}

export async function setup({
  provide,
}: {
  provide: (key: string, value: unknown) => void;
}) {
  loadEnvLocal();
  // These suites create users and files, so never let them near a hosted project.
  if (!isLoopbackUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    throw new Error(
      "Integration tests need NEXT_PUBLIC_SUPABASE_URL to be local Supabase",
    );
  }
  ephemeral = await createEphemeralDb();
  process.env.DATABASE_URL = ephemeral.url;
  provide("databaseUrl", ephemeral.url);
}

export async function teardown() {
  if (ephemeral) {
    await ephemeral.drop();
    ephemeral = undefined;
  }
}
