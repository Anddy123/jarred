import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { getPurchaseBalance } from "@/data/booking/balance";
import { cancelBooking, type CancelOptions } from "@/data/booking/cancel";
import { getDb, schema } from "@/db";
import { book, buy, clearBookings, inHours, newClient, now } from "./support/rows";

// The one write behind every cancellation, over real rows.

const { bookings } = schema;

const cancel = (bookingId: string, patch: Partial<CancelOptions> = {}) =>
  getDb().transaction((tx) =>
    cancelBooking(tx, { bookingId, now, creditConsumed: false, ...patch }),
  );
const remaining = async (purchaseId: string) =>
  (await getPurchaseBalance(purchaseId, now))!.remaining;
const read = async (id: string) =>
  (await getDb().select().from(bookings).where(eq(bookings.id, id)))[0];

let clientId: string;
beforeEach(async () => {
  await clearBookings();
  clientId = await newClient();
});
afterAll(clearBookings);

describe("cancelling a booking", () => {
  test("returning the credit frees the slot and restores the session", async () => {
    const pack = await buy(clientId);
    const startsAt = inHours(24);
    const id = await book(clientId, pack, { startsAt });
    expect(await remaining(pack)).toBe(7);

    expect(await cancel(id)).toEqual({
      ok: true,
      alreadyCancelled: false,
      creditConsumed: false,
    });
    expect(await remaining(pack)).toBe(8);
    expect(await read(id)).toMatchObject({
      status: "cancelled",
      cancelledAt: now,
    });
    // The overlap constraint would refuse this if the slot were still taken.
    await book(clientId, pack, { startsAt });
  });

  test("consuming the credit leaves the session spent", async () => {
    const pack = await buy(clientId);
    const id = await book(clientId, pack);
    expect(await cancel(id, { creditConsumed: true })).toMatchObject({
      ok: true,
      creditConsumed: true,
    });
    expect(await remaining(pack)).toBe(7);
  });

  test("a booking with no purchase has no credit to consume", async () => {
    const id = await book(clientId, null, { serviceId: "online" });
    expect(await cancel(id, { creditConsumed: true })).toMatchObject({
      ok: true,
      creditConsumed: false,
    });
  });

  test("a second cancel changes nothing, even with a different choice", async () => {
    const pack = await buy(clientId);
    const id = await book(clientId, pack);
    const results = await Promise.all([
      cancel(id),
      cancel(id, { creditConsumed: true }),
    ]);
    const first = results.find((r) => r.ok && !r.alreadyCancelled);
    const second = results.find((r) => r.ok && r.alreadyCancelled);
    expect(first).toBeDefined();
    expect(second).toEqual({ ...first, alreadyCancelled: true });
  });

  test("refuses a session that has started", async () => {
    const id = await book(clientId, null, { startsAt: now });
    expect(await cancel(id)).toEqual({ ok: false, reason: "started" });
    expect((await read(id)).status).toBe("confirmed");
  });

  test("leaves a hold alone: somebody may be paying for it", async () => {
    const id = await book(null, null, {
      status: "pending",
      holdExpiresAt: inHours(1),
    });
    expect(await cancel(id)).toEqual({ ok: false, reason: "unpaid-hold" });
    expect((await read(id)).status).toBe("pending");
  });

  test("an unknown id is not found", async () => {
    expect(await cancel(randomUUID())).toEqual({
      ok: false,
      reason: "not-found",
    });
  });
});
