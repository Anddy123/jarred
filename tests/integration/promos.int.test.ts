import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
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
  createPromoCodeAction,
  deactivatePromoCodeAction,
} from "@/app/admin/pricing/actions";
import { listPromoCodes } from "@/data/promos/list";
import { getDb, schema } from "@/db";
import { startStripeStub, type StripeStub } from "../support/stripe-stub";

// The coach's promo code actions: the real Stripe SDK against the local stub and
// the ephemeral DB, checked through the admin table and what Stripe would honour.

const coach = vi.hoisted(() => ({ signedIn: true }));
vi.mock("@/lib/auth/owner", () => ({
  requireOwner: async () => {
    if (!coach.signedIn) throw new Error("Not authorized");
  },
}));

const { promoCodes } = schema;
let stripe: StripeStub;
let seeded: (typeof promoCodes.$inferSelect)[];

beforeAll(async () => {
  expect(process.env.DATABASE_URL).toMatch(/\/test_[0-9a-f]+$/);
  seeded = await getDb().select().from(promoCodes);
});
beforeEach(async () => {
  coach.signedIn = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
  stripe = await startStripeStub({ webhookSecret: "whsec_promos" });
  process.env.STRIPE_API_BASE_URL = stripe.url;
  // getStripe() keeps one client per key, and each test has its own stub.
  process.env.STRIPE_SECRET_KEY = `sk_test_${randomUUID()}`;
  await getDb().delete(promoCodes);
  return async () => {
    vi.restoreAllMocks();
    await stripe.close();
  };
});
afterAll(async () => {
  await getDb().delete(promoCodes);
  await getDb().insert(promoCodes).values(seeded);
  delete process.env.STRIPE_API_BASE_URL;
});

const draft = {
  code: "SPRING",
  percentOff: 20 as number | null,
  amountOffCents: null as number | null,
  maxRedemptions: null as number | null,
  expiresOn: null as string | null,
};
const table = async () => (await listPromoCodes()).codes;

/** Makes the database refuse to record a code as active. */
async function withBrokenSave(task: () => Promise<void>) {
  await getDb().execute(
    sql`alter table promo_codes add constraint broken check (status <> 'active')`,
  );
  try {
    await task();
  } finally {
    await getDb().execute(
      sql`alter table promo_codes drop constraint if exists broken`,
    );
  }
}

describe("creating a code", () => {
  test("makes a percentage code that Stripe honours and the table shows", async () => {
    expect(
      await createPromoCodeAction({
        ...draft,
        code: "spring",
        maxRedemptions: 25,
        expiresOn: "2027-01-31",
      }),
    ).toEqual({ ok: true });

    expect(stripe.promos.discount("Spring", 10_000).total).toBe(8_000);
    expect(await table()).toEqual([
      {
        id: expect.any(String),
        code: "SPRING",
        percentOff: 20,
        amountOffCents: null,
        maxRedemptions: 25,
        expiresAt: "2027-02-01T06:59:59.000Z",
        uses: 0,
        status: "active",
      },
    ]);
  });

  test("makes an amount-off code in dollars", async () => {
    await createPromoCodeAction({
      ...draft,
      percentOff: null,
      amountOffCents: 1500,
    });
    expect(stripe.promos.discount("SPRING", 9_500).total).toBe(8_000);
    expect(await table()).toMatchObject([
      { amountOffCents: 1500, percentOff: null, expiresAt: null },
    ]);
  });

  test("refuses bad input and anyone who isn't the coach", async () => {
    expect(await createPromoCodeAction({ ...draft, percentOff: 120 })).toEqual({
      ok: false,
      error: "A code can't take off more than 100%.",
    });
    coach.signedIn = false;
    expect((await createPromoCodeAction(draft)).ok).toBe(false);
    expect((await deactivatePromoCodeAction(randomUUID())).ok).toBe(false);
    expect(stripe.promos.coupons.size).toBe(0);
    expect(await table()).toEqual([]);
  });

  test("a code in use can't be made again, even twice at once", async () => {
    const results = await Promise.all([
      createPromoCodeAction(draft),
      createPromoCodeAction({ ...draft, code: "Spring", percentOff: 50 }),
    ]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(await createPromoCodeAction(draft)).toEqual({
      ok: false,
      error: expect.stringContaining("already in use"),
    });
    expect(await table()).toHaveLength(1);
    expect(stripe.promos.codes.size).toBe(1);
  });

  test("a code made in the Stripe dashboard is listed and can't be duplicated", async () => {
    const coupon = stripe.promos.createCoupon({ percent_off: "10" });
    const made = stripe.promos.createCode({
      code: "SPRING",
      "promotion[type]": "coupon",
      "promotion[coupon]": coupon.id,
    });
    expect(await createPromoCodeAction(draft)).toMatchObject({
      ok: false,
      error: expect.stringContaining("already in use"),
    });
    expect(await table()).toMatchObject([
      { id: made.id, code: "SPRING", percentOff: 10, status: "active" },
    ]);
    // Nothing left over from the refused attempt.
    expect([...stripe.promos.coupons.keys()]).toEqual([coupon.id]);

    expect(await deactivatePromoCodeAction(made.id)).toEqual({ ok: true });
    expect(stripe.promos.findActive("SPRING")).toBeUndefined();
  });
});

describe("when something fails half way", () => {
  test("Stripe made the code but the database didn't: the code is taken back", async () => {
    await withBrokenSave(async () => {
      expect((await createPromoCodeAction(draft)).ok).toBe(false);
    });
    expect(stripe.promos.findActive("SPRING")).toBeUndefined();
    expect(await table()).toEqual([]);
    expect(await createPromoCodeAction(draft)).toEqual({ ok: true });
  });

  test("Stripe made the code but its answer was lost: the code is taken back", async () => {
    stripe.breakNext(/promotion_codes$/, "lose");
    expect((await createPromoCodeAction(draft)).ok).toBe(false);
    expect(stripe.promos.codes.size).toBe(1);
    expect(stripe.promos.findActive("SPRING")).toBeUndefined();
    expect(await table()).toEqual([]);
  });

  test("a code that can't be taken back stays visible and can be switched off", async () => {
    await withBrokenSave(async () => {
      stripe.breakNext(/promotion_codes\/promo_/, "refuse");
      expect(await createPromoCodeAction(draft)).toMatchObject({
        ok: false,
        error: expect.stringContaining("Switch it off in the table"),
      });
    });
    expect(stripe.promos.findActive("SPRING")).toBeDefined();
    const [left] = await table();
    expect(left).toMatchObject({ code: "SPRING", status: "active" });

    expect(await deactivatePromoCodeAction(left.id)).toEqual({ ok: true });
    expect(stripe.promos.findActive("SPRING")).toBeUndefined();
    expect(await table()).toMatchObject([{ status: "off" }]);
  });
});

describe("Stripe decides what works", () => {
  test("switching a code off stops it and frees the name", async () => {
    await createPromoCodeAction(draft);
    const [{ id }] = await table();
    expect(await deactivatePromoCodeAction(id)).toEqual({ ok: true });
    expect(await table()).toMatchObject([{ id, status: "off" }]);
    expect(stripe.promos.findActive("SPRING")).toBeUndefined();

    expect(await createPromoCodeAction(draft)).toEqual({ ok: true });
    expect((await table()).map(({ status }) => status)).toEqual([
      "active",
      "off",
    ]);
  });

  test("uses are counted, and a used-up code can be made again", async () => {
    await createPromoCodeAction({ ...draft, maxRedemptions: 1 });
    stripe.promos.redeem(stripe.promos.findActive("SPRING")!.id);
    expect(await table()).toMatchObject([{ uses: 1, status: "used-up" }]);
    expect(await createPromoCodeAction(draft)).toEqual({ ok: true });
  });

  test("a code that expired by itself says so", async () => {
    await createPromoCodeAction({ ...draft, expiresOn: "2027-01-31" });
    stripe.promos.findActive("SPRING")!.expires_at = 1;
    expect(await table()).toMatchObject([{ status: "expired" }]);
  });

  test("a failed switch-off says the code may still work", async () => {
    await createPromoCodeAction(draft);
    const [{ id }] = await table();
    stripe.breakNext(/promotion_codes\/promo_/, "refuse");
    expect(await deactivatePromoCodeAction(id)).toEqual({
      ok: false,
      error: expect.stringContaining("may still work"),
    });
    expect(await table()).toMatchObject([{ status: "active" }]);
  });

  test("with Stripe unreachable the table still loads and claims nothing", async () => {
    await createPromoCodeAction(draft);
    stripe.breakNext(/promotion_codes$/, "refuse");
    const { codes, stripeReachable } = await listPromoCodes();
    expect(stripeReachable).toBe(false);
    expect(codes).toMatchObject([{ status: "unknown", uses: null }]);
  });

  test("the demo codes aren't shown as working", async () => {
    await getDb().insert(promoCodes).values(seeded);
    expect(seeded).toHaveLength(2);
    expect((await table()).map(({ code, status }) => [code, status])).toEqual([
      ["NEWYEAR", "off"],
      ["FRIEND", "off"],
    ]);
  });
});
