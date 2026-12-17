import { randomUUID } from "node:crypto";
import { eq, notInArray } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import {
  archiveServiceAction,
  saveServiceAction,
} from "@/app/admin/pricing/actions";
import { startCheckout } from "@/data/booking/checkout";
import {
  getAllServices,
  getBookingDays,
  getLiveServices,
  getNextOpenSlot,
} from "@/data/queries";
import * as seed from "@/data/seed";
import type { ServiceInput } from "@/data/service-input";
import { getDb, schema } from "@/db";
import { toServiceRow } from "@/db/mappers";
import { NotOwnerError } from "@/lib/auth/owner";

// The coach's pricing actions against the ephemeral DB, checked through what the
// homepage and /book read.

const state = vi.hoisted(() => ({ owner: true, expired: [] as string[] }));
vi.mock("@/lib/auth/owner", () => {
  class NotOwnerError extends Error {}
  return {
    NotOwnerError,
    requireOwner: async () => {
      if (!state.owner) throw new NotOwnerError("Not authorized");
    },
  };
});
vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  updateTag: (tag: string) => void state.expired.push(tag),
}));

const { services } = schema;

async function reset() {
  const db = getDb();
  await db.delete(services).where(
    notInArray(
      services.id,
      seed.services.map(({ id }) => id),
    ),
  );
  for (const [i, service] of seed.services.entries()) {
    await db
      .update(services)
      .set(toServiceRow(service, i))
      .where(eq(services.id, service.id));
  }
}

beforeAll(() => {
  expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
});
beforeEach(async () => {
  state.owner = true;
  state.expired = [];
  await reset();
});
afterAll(reset);

const pack: ServiceInput = {
  id: "pack-8",
  create: false,
  name: "8-session pack",
  type: "pack",
  priceCents: 68000,
  sessions: 8,
  minutes: 60,
  expiryDays: 60,
  badge: "Most popular",
  description: "Two sessions a week for a month — the sweet spot for results.",
  live: true,
};
const live = async (id: string) =>
  (await getLiveServices()).find((service) => service.id === id);

describe("saving a service", () => {
  test("an edit reaches the public pages and expires their cache", async () => {
    const result = await saveServiceAction({
      ...pack,
      priceCents: 72000,
      name: " Big pack ",
    });
    expect(result).toMatchObject({ ok: true, service: { name: "Big pack" } });
    expect(await live("pack-8")).toMatchObject({
      priceCents: 72000,
      pricing: { label: "Big pack", cta: "Buy pack" },
      sold30d: 6,
    });
    expect(state.expired).toEqual(["services"]);
  });

  test("a new service is listed last, with copy for both pages", async () => {
    const id = randomUUID();
    const result = await saveServiceAction({
      ...pack,
      id,
      create: true,
      name: "Starter",
      sessions: 4,
    });
    expect(result.ok).toBe(true);
    const last = (await getAllServices()).at(-1)!;
    expect(last).toMatchObject({
      id,
      sold30d: 0,
      booking: { unit: "4 sessions", where: "[Gym name], Phoenix" },
      pricing: { label: "Starter" },
    });
  });

  test("saving a new service twice doesn't add it twice", async () => {
    const input = { ...pack, id: randomUUID(), create: true };
    await saveServiceAction(input);
    await saveServiceAction({ ...input, priceCents: 5000 });
    const all = await getAllServices();
    expect(all).toHaveLength(seed.services.length + 1);
    expect(all.at(-1)?.priceCents).toBe(5000);
  });

  test("invalid input says what is wrong and changes nothing", async () => {
    expect(await saveServiceAction({ ...pack, priceCents: 10 })).toEqual({
      ok: false,
      error: "A service on the site must cost at least $0.50.",
    });
    expect(await saveServiceAction(null)).toMatchObject({ ok: false });
    expect((await live("pack-8"))?.priceCents).toBe(68000);
    expect(state.expired).toEqual([]);
  });

  test("only the coach can save or archive", async () => {
    state.owner = false;
    expect(NotOwnerError).toBeDefined();
    expect((await saveServiceAction(pack)).ok).toBe(false);
    expect((await archiveServiceAction("pack-8")).ok).toBe(false);
    expect(await live("pack-8")).toBeDefined();
  });

  test("a service that doesn't exist can't be edited", async () => {
    const result = await saveServiceAction({ ...pack, id: "nope" });
    expect(result).toMatchObject({ ok: false });
  });
});

describe("hiding and archiving", () => {
  test("a hidden service leaves the site but stays in admin", async () => {
    await saveServiceAction({ ...pack, live: false });
    expect(await live("pack-8")).toBeUndefined();
    expect((await getAllServices()).map(({ id }) => id)).toContain("pack-8");
  });

  test("archiving keeps the row, because sales refer to it", async () => {
    expect(await archiveServiceAction("one-to-one")).toEqual({ ok: true });
    expect((await getAllServices()).map(({ id }) => id)).not.toContain(
      "one-to-one",
    );
    const [row] = await getDb()
      .select()
      .from(services)
      .where(eq(services.id, "one-to-one"));
    expect(row).toMatchObject({ live: false, archivedAt: expect.any(Date) });
    expect(state.expired).toEqual(["services"]);

    const sale = await startCheckout({
      serviceId: "one-to-one",
      startsAt: new Date().toISOString(),
      name: "Jordan Smith",
      email: "archived@example.com",
      phone: "6025550100",
      goal: "Build strength",
      notes: "",
      agreed: true,
    });
    expect(sale).toMatchObject({
      ok: false,
      error: "That service is no longer available.",
    });
  });

  test("an archived service can't be brought back by a stale form", async () => {
    await archiveServiceAction("pack-8");
    expect((await saveServiceAction(pack)).ok).toBe(false);
    expect(await live("pack-8")).toBeUndefined();
  });

  test("with nothing live, the pages' reads still work", async () => {
    await getDb().update(services).set({ live: false });
    expect(await getLiveServices()).toEqual([]);
    expect(await getNextOpenSlot()).toBeNull();
    expect(await getBookingDays([])).toEqual({});
  });
});
