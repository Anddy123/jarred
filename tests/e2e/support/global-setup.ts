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

/** The shared client is a subscriber, so the portal shows their programming. */
async function giveSubscription(userId: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  await sql`
    insert into subscriptions (client_id, service_id, stripe_subscription_id,
      stripe_customer_id, status, current_period_end, paid_through)
    select id, 'online', 'sub_e2e', 'cus_e2e', 'active',
      now() + interval '30 days', now() + interval '30 days'
    from clients where user_id = ${userId}`;
  await sql.end();
}

// Runs once the app is up (scripts/e2e-server.ts made the database). Returns the
// teardown.
export default async function globalSetup() {
  const coachId = await saveSignedInState(coachEmail, coachState);
  const clientId = await saveSignedInState(clientEmail, clientState);
  await giveSubscription(clientId);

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
