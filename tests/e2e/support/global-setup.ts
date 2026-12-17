import postgres from "postgres";
import { dropDb } from "../../../scripts/test-db.ts";
import { deleteUser, saveSignedInState } from "./auth";
import {
  clientEmail,
  clientState,
  coachEmail,
  coachState,
  dbName,
} from "./env";

// Runs once the app is up (scripts/e2e-server.ts made the database). Returns the
// teardown.
export default async function globalSetup() {
  const coachId = await saveSignedInState(coachEmail, coachState);
  await saveSignedInState(clientEmail, clientState);

  return async () => {
    // Auth users live in the shared local Supabase: remove every one this run
    // made, including those provisioned by the payment webhook.
    const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
    const rows = await sql<{ user_id: string }[]>`
      select user_id from clients where user_id is not null`;
    await sql.end();
    for (const id of [coachId, ...rows.map((row) => row.user_id)]) {
      await deleteUser(id);
    }
    await dropDb(dbName);
  };
}
