import "server-only";
import { and, eq, isNull, max } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { rowToService } from "@/db/mappers";
import { withDisplay, type ServiceInput } from "./service-input";
import type { Service } from "./types";

// Writes behind the admin pricing form. Input is already validated.

const { services, siteContent } = schema;

/** The saved service, or null if it doesn't exist or has been archived. */
export async function saveService(
  input: ServiceInput,
): Promise<Service | null> {
  const { id, create, ...fields } = input;
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(services)
      .where(eq(services.id, id))
      .for("update");
    if (row ? row.archivedAt : !create) return null;

    const [site] = await tx
      .select({ name: siteContent.gymName, location: siteContent.location })
      .from(siteContent)
      .limit(1);
    const gym = [site?.name, site?.location.split(",")[0]]
      .filter(Boolean)
      .join(", ");
    const values = {
      ...fields,
      ...withDisplay(fields, row ? rowToService(row) : null, gym),
    };
    if (row) {
      const [saved] = await tx
        .update(services)
        .set(values)
        .where(eq(services.id, id))
        .returning();
      return rowToService(saved);
    }

    const [last] = await tx.select({ sort: max(services.sort) }).from(services);
    const [saved] = await tx
      .insert(services)
      .values({ ...values, id, sold30d: 0, sort: (last.sort ?? -1) + 1 })
      .returning();
    return rowToService(saved);
  });
}

/**
 * Takes a service out of admin and off the site for good. The row stays, because
 * bookings and purchases refer to it. Archiving twice is fine.
 */
export async function archiveService(id: string): Promise<void> {
  await getDb()
    .update(services)
    .set({ live: false, archivedAt: new Date() })
    .where(and(eq(services.id, id), isNull(services.archivedAt)));
}
