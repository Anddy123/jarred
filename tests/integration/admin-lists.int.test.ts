import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { listUpcomingBookings } from "@/data/admin-bookings";
import { listClients } from "@/data/admin-clients";
import { getDb, schema } from "@/db";
import {
  book,
  buy,
  clearBookings,
  inHours,
  newClient,
  now,
  subscribe,
} from "./support/rows";

// What the coach's Bookings and Clients screens show. The clock is fixed at
// 5:00 AM in Phoenix on Sunday, Jan 10, 2027.

const clear = async () => {
  await clearBookings();
  await getDb().delete(schema.clients);
};
beforeEach(clear);
afterAll(clear);

describe("upcoming bookings", () => {
  const upcoming = (page?: string) => listUpcomingBookings(page, now);

  test("shows who, what and when in Phoenix, soonest first", async () => {
    const clientId = await newClient();
    const pack = await buy(clientId);
    const single = await buy(clientId, { serviceId: "one-to-one", sessions: 1 });
    await book(clientId, single, {
      serviceId: "one-to-one",
      startsAt: inHours(48),
    });
    // 11:30 PM in Phoenix is already the next day in UTC.
    await book(clientId, pack, {
      startsAt: new Date("2027-01-11T06:30:00Z"),
      contactName: "<b>Ana</b>",
      contactEmail: "ana@example.com",
      contactPhone: "(602) 555-0199",
      goal: "Lose fat",
      notes: "Bad knee",
    });
    await book(clientId, null, { serviceId: "online", startsAt: inHours(72) });

    const { rows } = await upcoming();
    expect(rows[0]).toEqual({
      id: expect.any(String),
      day: "Sun, Jan 10",
      time: "11:30 PM",
      minutes: 60,
      started: false,
      name: "<b>Ana</b>",
      email: "ana@example.com",
      phone: "(602) 555-0199",
      service: "8-session pack",
      funding: "pack",
      goal: "Lose fat",
      notes: "Bad knee",
      startsAt: "2027-01-11T06:30:00.000Z",
    });
    expect(rows.map((row) => row.funding)).toEqual(["pack", "single", "none"]);
  });

  test("leaves out finished, cancelled and unpaid ones", async () => {
    const clientId = await newClient();
    await book(clientId, null, { startsAt: inHours(-1) });
    await book(clientId, null, { status: "cancelled" });
    await book(null, null, { status: "pending", holdExpiresAt: inHours(1) });
    expect(await upcoming()).toEqual({ rows: [], total: 0, page: 1, pages: 1 });
  });

  test("keeps a session in progress, marked as started", async () => {
    await book(await newClient(), null, { startsAt: inHours(-0.5) });
    expect((await upcoming()).rows).toMatchObject([{ started: true }]);
  });

  test("pages a full calendar", async () => {
    const clientId = await newClient();
    for (let i = 0; i < 26; i++) await book(clientId, null);
    const first = await upcoming();
    expect(first).toMatchObject({ total: 26, page: 1, pages: 2 });
    expect(first.rows).toHaveLength(25);
    expect((await upcoming("2")).rows).toHaveLength(1);
  });
});

describe("the client list", () => {
  const list = (page?: string) => listClients(page, now);

  test("shows contact details, balance, subscription and next session", async () => {
    const id = await newClient({
      name: "Ana",
      email: "ana@example.com",
      phone: "6025550199",
    });
    const pack = await buy(id);
    await book(id, pack, { startsAt: inHours(-30) });
    await book(id, pack, { startsAt: inHours(54) });
    await book(id, pack, { startsAt: inHours(30) });
    await book(id, pack, { startsAt: inHours(4), status: "cancelled" });
    await subscribe(id, { paidThrough: inHours(100) });

    expect((await list()).rows).toEqual([
      {
        id,
        name: "Ana",
        email: "ana@example.com",
        phone: "6025550199",
        balance: { remaining: 5, sessions: 8 },
        subscription: "Active",
        nextSession: { day: "Mon, Jan 11", time: "11:00 AM" },
      },
    ]);
  });

  test("someone who has bought nothing is still listed", async () => {
    await getDb().insert(schema.clients).values({ email: "new@example.com" });
    expect((await list()).rows).toEqual([
      {
        id: expect.any(String),
        name: null,
        email: "new@example.com",
        phone: null,
        balance: { remaining: 0, sessions: 0 },
        subscription: null,
        nextSession: null,
      },
    ]);
  });

  test("a live subscription speaks for a client over an ended one", async () => {
    const id = await newClient();
    await subscribe(id, { status: "past_due", createdAt: inHours(-900) });
    await subscribe(id, { status: "canceled", createdAt: inHours(-100) });
    expect((await list()).rows[0].subscription).toBe("Payment overdue");
  });

  test("goes by name whatever the case, a page at a time", async () => {
    await newClient({ name: "bea" });
    await newClient({ name: "Cy" });
    await newClient({ name: "Abe" });
    for (let i = 0; i < 23; i++) await newClient({ name: "Zed" });
    const first = await list();
    expect(first.rows.slice(0, 3).map((row) => row.name)).toEqual([
      "Abe",
      "bea",
      "Cy",
    ]);
    expect(first).toMatchObject({ total: 26, pages: 2 });
    const second = await list("2");
    expect(second.rows).toHaveLength(1);
    expect(first.rows).not.toContainEqual(second.rows[0]);
  });
});
