import { randomBytes } from "node:crypto";

// Coupons and promotion codes for the Stripe stub, with the rules the app leans
// on: a code is unique among active ones whatever its case, and stops being
// active by itself once it expires or is used up.

interface StubCoupon {
  id: string;
  object: "coupon";
  percent_off: number | null;
  amount_off: number | null;
  currency: string | null;
  duration: string;
  name: string | null;
  valid: boolean;
}

interface StubPromo {
  id: string;
  object: "promotion_code";
  active: boolean;
  code: string;
  created: number;
  expires_at: number | null;
  max_redemptions: number | null;
  times_redeemed: number;
  metadata: Record<string, string>;
  promotion: { type: "coupon"; coupon: string };
}

type Form = Record<string, string>;

const id = (prefix: string) => `${prefix}_${randomBytes(12).toString("hex")}`;
const numberOr = (value: string | undefined) =>
  value === undefined ? null : Number(value);

export type PromoStub = ReturnType<typeof createPromoStub>;

export function createPromoStub() {
  const coupons = new Map<string, StubCoupon>();
  const codes = new Map<string, StubPromo>();

  function isActive(promo: StubPromo): boolean {
    return (
      promo.active &&
      coupons.has(promo.promotion.coupon) &&
      (promo.expires_at === null || promo.expires_at * 1000 > Date.now()) &&
      (promo.max_redemptions === null ||
        promo.times_redeemed < promo.max_redemptions)
    );
  }

  function findActive(code: string) {
    return [...codes.values()].find(
      (promo) =>
        isActive(promo) && promo.code.toUpperCase() === code.toUpperCase(),
    );
  }

  /** As the API returns it; list calls expand the coupon. */
  const present = (promo: StubPromo, expand = false) => ({
    ...promo,
    active: isActive(promo),
    promotion: expand
      ? {
          type: "coupon",
          coupon: coupons.get(promo.promotion.coupon) ?? null,
        }
      : promo.promotion,
  });

  function createCoupon(form: Form): StubCoupon {
    const percent = numberOr(form.percent_off);
    const amount = numberOr(form.amount_off);
    if ((percent === null) === (amount === null)) {
      throw new Error("Send exactly one of percent_off and amount_off");
    }
    if (amount !== null && !form.currency) throw new Error("Missing currency");
    if ((form.name ?? "").length > 40) throw new Error("Name is too long");
    const coupon: StubCoupon = {
      id: id("co"),
      object: "coupon",
      percent_off: percent,
      amount_off: amount,
      currency: form.currency ?? null,
      duration: form.duration ?? "once",
      name: form.name ?? null,
      valid: true,
    };
    coupons.set(coupon.id, coupon);
    return coupon;
  }

  function createCode(form: Form): StubPromo {
    const coupon = form["promotion[coupon]"];
    if (form["promotion[type]"] !== "coupon" || !coupons.has(coupon)) {
      throw new Error("No such coupon");
    }
    if (!/^[A-Za-z0-9-]+$/.test(form.code)) throw new Error("Invalid code");
    if (findActive(form.code)) {
      throw new Error(
        `An active promotion code with \`code: ${form.code}\` already exists.`,
      );
    }
    const expiresAt = numberOr(form.expires_at);
    if (expiresAt !== null && expiresAt * 1000 <= Date.now()) {
      throw new Error("expires_at must be in the future");
    }
    const metadata: Record<string, string> = {};
    for (const [key, value] of Object.entries(form)) {
      const name = /^metadata\[(.+)\]$/.exec(key)?.[1];
      if (name) metadata[name] = value;
    }
    const promo: StubPromo = {
      id: id("promo"),
      object: "promotion_code",
      active: true,
      code: form.code,
      created: Math.floor(Date.now() / 1000),
      expires_at: expiresAt,
      max_redemptions: numberOr(form.max_redemptions),
      times_redeemed: 0,
      metadata,
      promotion: { type: "coupon", coupon },
    };
    codes.set(promo.id, promo);
    return promo;
  }

  return {
    coupons,
    codes,
    createCoupon,
    createCode,
    findActive,

    /** The total after a code, or an error if the code can't be used. */
    discount(code: string, amount: number) {
      const promo = findActive(code);
      if (!promo) throw new Error("This code is invalid");
      const coupon = coupons.get(promo.promotion.coupon)!;
      const off =
        coupon.amount_off ??
        Math.round((amount * (coupon.percent_off ?? 0)) / 100);
      const total = Math.max(0, amount - off);
      if (total > 0 && total < 50) throw new Error("Below the minimum charge");
      return { promo, total };
    },

    redeem(promoId: string) {
      codes.get(promoId)!.times_redeemed += 1;
    },

    /** Answers the promotion endpoints; undefined for any other path. */
    async handle(
      method: string,
      path: string,
      query: URLSearchParams,
      readForm: () => Promise<Form>,
    ): Promise<unknown> {
      const [, resource, itemId] =
        /^\/v1\/(coupons|promotion_codes)(?:\/([^/]+))?$/.exec(path) ?? [];
      if (!resource) return undefined;

      if (resource === "coupons") {
        if (method === "POST" && !itemId) return createCoupon(await readForm());
        if (method === "DELETE" && coupons.delete(itemId)) {
          return { id: itemId, object: "coupon", deleted: true };
        }
        throw new Error("No such coupon");
      }

      if (method === "POST" && !itemId) {
        return present(createCode(await readForm()));
      }
      if (!itemId) {
        const code = query.get("code")?.toUpperCase();
        const active = query.get("active");
        const data = [...codes.values()]
          .reverse()
          .map((promo) => present(promo, query.has("expand[0]")))
          .filter((promo) => !code || promo.code.toUpperCase() === code)
          .filter((promo) => !active || String(promo.active) === active);
        return { object: "list", url: path, has_more: false, data };
      }
      const promo = codes.get(itemId);
      if (!promo) throw new Error(`No such promotion code: '${itemId}'`);
      if (method === "POST") {
        const { active } = await readForm();
        if (active) promo.active = active === "true";
      }
      return present(promo);
    },
  };
}
