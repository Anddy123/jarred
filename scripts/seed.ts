import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { notInArray } from "drizzle-orm";
import * as seed from "../src/data/seed.ts";
import { parseTimeOffDates } from "../src/data/time-off.ts";
import {
  AVAILABILITY_ID,
  toServiceRow,
  toSiteContentRow,
  toTestimonialRow,
} from "../src/db/mappers.ts";
import * as schema from "../src/db/schema.ts";

// Loads the demo data from src/data/seed.ts into the database. Idempotent:
// resets the six content tables. Services are updated in place, and others
// archived, because bookings and purchases refer to them; clients, purchases and
// bookings are left alone. Run via `pnpm db:seed` against the DATABASE_URL in the
// environment (local dev or an ephemeral test DB).

export async function seedDatabase(
  db: ReturnType<typeof drizzle<typeof schema>>,
): Promise<void> {
  await db.delete(schema.timeOff);
  await db.delete(schema.availability);
  await db.delete(schema.testimonials);
  await db.delete(schema.siteContent);
  await db.delete(schema.promoCodes);
  // Bookings and purchases may refer to services the coach added.
  await db
    .update(schema.services)
    .set({ live: false, archivedAt: new Date() })
    .where(
      notInArray(
        schema.services.id,
        seed.services.map((service) => service.id),
      ),
    );

  for (const [i, service] of seed.services.entries()) {
    const row = toServiceRow(service, i);
    await db
      .insert(schema.services)
      .values(row)
      .onConflictDoUpdate({ target: schema.services.id, set: row });
  }

  await db.insert(schema.promoCodes).values(
    seed.promoCodes.map((promo, i) => ({
      ...promo,
      expiresAt: promo.expiresAt ? new Date(promo.expiresAt) : null,
      status: "inactive" as const,
      // Keeps them in the order above; the newest code is listed first.
      createdAt: new Date(Date.UTC(2026, 0, seed.promoCodes.length - i)),
    })),
  );

  await db
    .insert(schema.siteContent)
    .values(toSiteContentRow(seed.siteContent));

  await db
    .insert(schema.testimonials)
    .values(seed.testimonials.map((t, i) => toTestimonialRow(t, i)));

  await db.insert(schema.availability).values({
    id: AVAILABILITY_ID,
    days: seed.availability.days,
    rules: seed.availability.rules,
  });

  await db.insert(schema.timeOff).values(
    seed.availability.timeOff.map((entry, i) => ({
      id: `timeoff-${i}`,
      dates: entry.dates,
      ...parseTimeOffDates(entry.dates, new Date()),
      reason: entry.reason,
      sort: i,
    })),
  );
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  const client = postgres(url);
  const db = drizzle(client, { schema });
  try {
    await seedDatabase(db);
    console.log("Seeded database from src/data/seed.ts");
  } finally {
    await client.end();
  }
}

// Run as a script when invoked directly (not when imported by a test).
const invokedDirectly =
  process.argv[1] !== undefined && process.argv[1].endsWith("seed.ts");
if (invokedDirectly) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
