import { createEphemeralDb, type EphemeralDb } from "../../scripts/test-db.ts";

// Vitest global setup: stand up one ephemeral DB for the whole integration
// run, expose its URL via DATABASE_URL (and a provide() value), drop it after.

let ephemeral: EphemeralDb | undefined;

export async function setup({
  provide,
}: {
  provide: (key: string, value: unknown) => void;
}) {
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
