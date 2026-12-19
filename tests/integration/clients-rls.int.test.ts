import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

// Integration test for the `clients` table RLS contract (#2):
//   - an authenticated client may read ONLY its own row (auth.uid() = user_id)
//   - it may not write any row, its own included, so it can't claim an email
//   - the service-role path (RLS bypass) has full access
//
// RLS is observed through the Postgres role + JWT-claim seam exactly as GoTrue
// drives it in production: we `SET ROLE authenticated` and set
// `request.jwt.claims` so `auth.uid()` returns the acting user. The global-setup
// ephemeral DB has no `auth` schema (plain CREATE DATABASE), so this suite
// stands up its own ephemeral DB with a minimal auth shim (auth.uid reading the
// JWT claim) before applying the real migrations. See 03/05 in the impl notes.

const BASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const MIGRATIONS = [
  "0000_foundation.sql",
  "0001_clients_auth.sql",
  "0003_booking.sql",
  "0004_subscriptions.sql",
];

// Minimal GoTrue-compatible auth shim: auth.uid() reads the uuid from the
// `request.jwt.claims` GUC the way Supabase's real function does.
const AUTH_SHIM = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid
    $$;
  CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb
    LANGUAGE sql STABLE AS $$
      SELECT coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb
    $$;
`;

function adminUrl(): string {
  const url = new URL(BASE_URL);
  url.pathname = "/postgres";
  return url.toString();
}

function readMigration(name: string): string {
  const sql = readFileSync(
    join(process.cwd(), "supabase", "migrations", name),
    "utf8",
  );
  return sql.replace(/--> statement-breakpoint/g, "");
}

type Tx = postgres.TransactionSql<Record<string, never>>;

/** Run a block acting as a specific authenticated user id, inside a role switch. */
async function asUser<T>(
  client: postgres.Sql,
  userId: string | null,
  fn: (sql: Tx) => Promise<T>,
): Promise<T> {
  return client.begin(async (tx) => {
    const claims = userId
      ? JSON.stringify({ sub: userId, role: "authenticated" })
      : "{}";
    await tx.unsafe(`SET LOCAL ROLE authenticated`);
    await tx.unsafe(`SELECT set_config('request.jwt.claims', $1, true)`, [
      claims,
    ]);
    return fn(tx);
  }) as Promise<T>;
}

let dbName: string;
let dbUrl: string;
let root: postgres.Sql; // service-role-equivalent superuser connection

const userA = randomUUID();
const userB = randomUUID();

beforeAll(async () => {
  dbName = `test_${randomUUID().replace(/-/g, "")}`;
  const admin = postgres(adminUrl(), { max: 1 });
  try {
    await admin.unsafe(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.end();
  }

  const url = new URL(BASE_URL);
  url.pathname = `/${dbName}`;
  dbUrl = url.toString();

  root = postgres(dbUrl, { max: 1 });
  await root.unsafe(AUTH_SHIM);
  for (const m of MIGRATIONS) {
    await root.unsafe(readMigration(m));
  }
  // Let the authenticated role reach the table (Supabase auto-grants this; our
  // blank DB doesn't, so grant it explicitly for the test).
  await root.unsafe(`GRANT USAGE ON SCHEMA public TO authenticated`);
  await root.unsafe(
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clients TO authenticated`,
  );
}, 60000);

afterAll(async () => {
  if (root) await root.end();
  const admin = postgres(adminUrl(), { max: 1 });
  try {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  } finally {
    await admin.end();
  }
});

describe("clients table RLS", () => {
  test("a client can read its own row", async () => {
    await root`INSERT INTO clients (user_id, email, name) VALUES (${userA}, ${"a@example.com"}, ${"Client A"})`;
    await asUser(root, userA, async (tx) => {
      const rows = await tx`SELECT user_id, email FROM clients`;
      expect(rows).toHaveLength(1);
      expect(rows[0].email).toBe("a@example.com");
    });
  });

  test("a client cannot read another client's row", async () => {
    // Seed B's row via the RLS-bypassing root connection (acts as the owner /
    // service-role provisioning path).
    await root`INSERT INTO clients (user_id, email, name) VALUES (${userB}, ${"b@example.com"}, ${"Client B"})`;

    await asUser(root, userA, async (tx) => {
      const rows = await tx`SELECT user_id FROM clients`;
      // A sees only its own row even though two rows exist.
      expect(rows.map((r) => r.user_id)).toEqual([userA]);
    });
  });

  test("a client cannot insert a row, not even for itself", async () => {
    const stranger = randomUUID();
    await expect(
      asUser(root, stranger, async (tx) => {
        await tx`INSERT INTO clients (user_id, email) VALUES (${stranger}, ${"victim@example.com"})`;
      }),
    ).rejects.toThrow(/row-level security/);
  });

  test("a client cannot change its own email or delete its row", async () => {
    await asUser(root, userA, async (tx) => {
      const update = await tx`UPDATE clients SET email = ${"b@example.com"}`;
      const remove = await tx`DELETE FROM clients`;
      expect([update.count, remove.count]).toEqual([0, 0]);
    });
  });

  test("purchases, bookings and Stripe events are closed to clients", async () => {
    await root.unsafe(
      `GRANT SELECT ON purchases, bookings, stripe_events TO authenticated`,
    );
    await root`INSERT INTO stripe_events (id, type) VALUES ('evt_1', 'x')`;
    await asUser(root, userA, async (tx) => {
      expect(await tx`SELECT id FROM stripe_events`).toHaveLength(0);
    });
    const [{ open }] = await root`
      SELECT count(*)::int AS open FROM pg_class c
      WHERE c.relname IN ('purchases', 'bookings', 'stripe_events')
        AND (NOT c.relrowsecurity OR EXISTS (
          SELECT 1 FROM pg_policies p WHERE p.tablename = c.relname))`;
    expect(open).toBe(0);
  });

  test("a client reads only its own subscriptions, and writes none", async () => {
    await root.unsafe(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON subscriptions TO authenticated`,
    );
    await root`
      INSERT INTO services (id, name, type, price_cents, sessions, minutes,
        expiry_days, badge, description, live, sold_30d, booking)
      VALUES ('online', 'Online', 'sub', 1, 0, 30, 0, '', '', true, 0, '{}')`;
    await root`
      INSERT INTO subscriptions (client_id, service_id, stripe_subscription_id,
        stripe_customer_id, status)
      SELECT id, 'online', 'sub_' || email, 'cus_' || email, 'active'
      FROM clients`;
    await root`
      INSERT INTO subscriptions (service_id, stripe_subscription_id,
        stripe_customer_id, status)
      VALUES ('online', 'sub_unclaimed', 'cus_x', 'active')`;

    await asUser(root, userA, async (tx) => {
      const rows =
        await tx`SELECT stripe_subscription_id AS id FROM subscriptions`;
      expect(rows.map((row) => row.id)).toEqual(["sub_a@example.com"]);
      const update = await tx`UPDATE subscriptions SET status = 'trialing'`;
      const remove = await tx`DELETE FROM subscriptions`;
      expect([update.count, remove.count]).toEqual([0, 0]);
    });
    await asUser(root, null, async (tx) => {
      expect(await tx`SELECT id FROM subscriptions`).toHaveLength(0);
    });
    await expect(
      asUser(root, userA, async (tx) => {
        await tx`
          INSERT INTO subscriptions (client_id, service_id,
            stripe_subscription_id, stripe_customer_id, status)
          SELECT id, 'online', 'sub_forged', 'cus_forged', 'active'
          FROM clients`;
      }),
    ).rejects.toThrow(/row-level security/);
  });

  test("a client cannot update another client's row", async () => {
    await asUser(root, userA, async (tx) => {
      const result =
        await tx`UPDATE clients SET name = ${"hacked"} WHERE user_id = ${userB}`;
      // RLS makes B's row invisible to A, so the UPDATE matches nothing.
      expect(result.count).toBe(0);
    });

    const [b] = await root`SELECT name FROM clients WHERE user_id = ${userB}`;
    expect(b.name).toBe("Client B");
  });

  test("an unauthenticated (no-claim) client sees no rows", async () => {
    await asUser(root, null, async (tx) => {
      const rows = await tx`SELECT user_id FROM clients`;
      expect(rows).toHaveLength(0);
    });
  });

  test("the service-role path (RLS bypass) sees every client row", async () => {
    const rows = await root`SELECT user_id FROM clients ORDER BY email`;
    expect(rows.map((r) => r.user_id).sort()).toEqual([userA, userB].sort());
  });
});
