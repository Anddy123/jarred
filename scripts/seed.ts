import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as seed from "../src/data/seed.ts";
import {
  AVAILABILITY_ID,
  toPromoCodeRow,
  toServiceRow,
  toSiteContentRow,
  toTestimonialRow,
} from "../src/db/mappers.ts";
import * as schema from "../src/db/schema.ts";

// Loads the demo data from src/data/seed.ts into the database. Idempotent:
// clears the six tables then re-inserts. Run via `pnpm db:seed` against the
// DATABASE_URL in the environment (local dev or an ephemeral test DB).

export async function seedDatabase(
  db: ReturnType<typeof drizzle<typeof schema>>,
): Promise<void> {
  await db.delete(schema.timeOff);
  await db.delete(schema.availability);
  await db.delete(schema.testimonials);
  await db.delete(schema.siteContent);
  await db.delete(schema.promoCodes);
  await db.delete(schema.services);

  await db
    .insert(schema.services)
    .values(seed.services.map((service, i) => toServiceRow(service, i)));

  await db
    .insert(schema.promoCodes)
    .values(seed.promoCodes.map((promo, i) => toPromoCodeRow(promo, i)));

  await db.insert(schema.siteContent).values(toSiteContentRow(seed.siteContent));

  await db
    .insert(schema.testimonials)
    .values(seed.testimonials.map((t, i) => toTestimonialRow(t, i)));

  await db.insert(schema.availability).values({
    id: AVAILABILITY_ID,
    days: seed.availability.days,
    rules: seed.availability.rules,
    slotTimes: seed.slotTimes,
    bookedSlots: seed.bookedSlots,
    minimumNoticeHours: seed.minimumNoticeHours,
  });

  await db.insert(schema.timeOff).values(
    seed.availability.timeOff.map((entry, i) => ({
      id: `timeoff-${i}`,
      dates: entry.dates,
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
