import { randomUUID } from "node:crypto";
import { upsertClientForContact } from "@/data/clients";
import { getDb, schema } from "@/db";

// Rows for the booking suites, on a fixed clock.

const { bookings, purchases, subscriptions } = schema;
const HOUR = 60 * 60 * 1000;
export const now = new Date("2027-01-10T12:00:00Z");
export const inHours = (hours: number) =>
  new Date(now.getTime() + hours * HOUR);

let nextSlot = 0;

export async function newClient(
  contact: { name?: string; email?: string; phone?: string } = {},
): Promise<string> {
  const row = await upsertClientForContact(getDb(), {
    email: `rows-${randomUUID()}@example.com`,
    name: "Jordan Smith",
    phone: "6025550100",
    ...contact,
  });
  return row.id;
}

/** An 8-session pack good for 60 days, unless `patch` says otherwise. */
export async function buy(
  clientId: string,
  patch: Partial<typeof purchases.$inferInsert> = {},
): Promise<string> {
  const [row] = await getDb()
    .insert(purchases)
    .values({
      clientId,
      serviceId: "pack-8",
      sessions: 8,
      minutes: 60,
      expiresAt: inHours(60 * 24),
      amountPaidCents: 68000,
      stripeCheckoutSessionId: `cs_${randomUUID()}`,
      ...patch,
    })
    .returning({ id: purchases.id });
  return row.id;
}

/** A confirmed hour, each in its own slot unless `patch` sets startsAt. */
export async function book(
  clientId: string | null,
  purchaseId: string | null,
  patch: Partial<typeof bookings.$inferInsert> = {},
): Promise<string> {
  const startsAt = patch.startsAt ?? inHours(100 + 2 * nextSlot++);
  const [row] = await getDb()
    .insert(bookings)
    .values({
      clientId,
      serviceId: "pack-8",
      purchaseId,
      contactName: "Jordan Smith",
      contactEmail: "jordan@example.com",
      contactPhone: "6025550100",
      goal: "Build strength",
      endsAt: new Date(startsAt.getTime() + HOUR),
      status: "confirmed",
      ...patch,
      startsAt,
    })
    .returning({ id: bookings.id });
  return row.id;
}

export async function subscribe(
  clientId: string,
  patch: Partial<typeof subscriptions.$inferInsert> = {},
): Promise<void> {
  await getDb()
    .insert(subscriptions)
    .values({
      clientId,
      serviceId: "online",
      stripeSubscriptionId: `sub_${randomUUID()}`,
      stripeCustomerId: `cus_${randomUUID()}`,
      status: "active",
      ...patch,
    });
}

export async function clearBookings(): Promise<void> {
  await getDb().delete(bookings);
  await getDb().delete(purchases);
  await getDb().delete(subscriptions);
}
