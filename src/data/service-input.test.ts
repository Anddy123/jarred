import { describe, expect, test } from "vitest";
import * as seed from "./seed";
import {
  serviceSaveSchema,
  withDisplay,
  type ServiceInput,
} from "./service-input";

const gym = "North Gym, Phoenix";

const single: ServiceInput = {
  id: "one-to-one",
  create: false,
  name: "1:1 Training session",
  type: "single",
  priceCents: 9500,
  sessions: 1,
  minutes: 60,
  expiryDays: 0,
  badge: "",
  description: "One private, in-person session.",
  live: true,
};

const accepts = (patch: object) =>
  serviceSaveSchema.safeParse({ ...single, ...patch }).success;

describe("what the coach may save", () => {
  test("a live service costs at least Stripe's 50 cents", () => {
    expect(accepts({ priceCents: 50 })).toBe(true);
    expect(accepts({ priceCents: 49 })).toBe(false);
    expect(accepts({ priceCents: 0, live: false })).toBe(true);
    expect(accepts({ priceCents: -100, live: false })).toBe(false);
  });

  test("prices are whole cents and within reason", () => {
    expect(accepts({ priceCents: 9500.5 })).toBe(false);
    expect(accepts({ priceCents: "9500" })).toBe(false);
    expect(accepts({ priceCents: 100_000_000 })).toBe(false);
  });

  test.each([
    ["single", 1, true],
    ["single", 2, false],
    ["pack", 2, true],
    ["pack", 1, false],
    ["group", 8, true],
    ["group", 0, false],
    ["sub", 0, true],
    ["sub", 4, false],
  ])("a %s with %i sessions: %s", (type, sessions, ok) => {
    expect(accepts({ type, sessions })).toBe(ok);
  });

  test("text is trimmed, bounded and free of control characters", () => {
    expect(serviceSaveSchema.parse({ ...single, name: "  Lift  " }).name).toBe(
      "Lift",
    );
    expect(accepts({ name: "   " })).toBe(false);
    expect(accepts({ name: "x".repeat(61) })).toBe(false);
    expect(accepts({ name: "a\u0000b" })).toBe(false);
    expect(accepts({ description: "x".repeat(121) })).toBe(false);
    expect(accepts({ badge: "Cheapest ever" })).toBe(false);
    expect(
      serviceSaveSchema.parse({ ...single, description: "One\nline" })
        .description,
    ).toBe("One line");
  });

  test("unknown fields are refused, and a new service needs a uuid", () => {
    expect(accepts({ sold30d: 999 })).toBe(false);
    expect(accepts({ create: true, id: "pack-8" })).toBe(false);
  });
});

describe("what the homepage and /book show", () => {
  test("a new pack gets complete copy from the form", () => {
    const pack: ServiceInput = {
      ...single,
      name: "Starter pack",
      type: "pack",
      sessions: 4,
      minutes: 45,
      badge: "Best value",
      description: "Four sessions to learn the basics.",
    };
    expect(withDisplay(pack, null, gym)).toEqual({
      booking: {
        tag: "Best value",
        description: "45 min · Four sessions to learn the basics.",
        unit: "4 sessions",
        where: gym,
      },
      pricing: {
        label: "Starter pack",
        description: "4 sessions. Four sessions to learn the basics.",
        cta: "Buy pack",
      },
    });
  });

  test("a subscription happens online and bills monthly", () => {
    const { booking, pricing } = withDisplay(
      { ...single, type: "sub", sessions: 0 },
      null,
      gym,
    );
    expect(booking).toMatchObject({ unit: "per month", where: "Video call" });
    expect(pricing?.cta).toBe("Subscribe");
  });

  test("an empty description leaves no loose punctuation", () => {
    const { booking, pricing } = withDisplay(
      { ...single, description: "" },
      null,
      gym,
    );
    expect(booking.description).toBe("60 min");
    expect(pricing?.description).toBe("60 minutes.");
  });

  const current = seed.services.find(({ id }) => id === "one-to-one")!;

  test("changing the price keeps hand-written copy", () => {
    const dearer: ServiceInput = { ...single, priceCents: 9900 };
    expect(withDisplay(dearer, current, gym)).toEqual({
      booking: current.booking,
      pricing: current.pricing,
    });
  });

  test("a changed field updates only the copy that states it", () => {
    const renamed = withDisplay({ ...single, name: "Solo" }, current, gym);
    expect(renamed.pricing).toEqual({ ...current.pricing, label: "Solo" });
    expect(renamed.booking).toEqual(current.booking);

    const shorter = withDisplay({ ...single, minutes: 45 }, current, gym);
    expect(shorter.booking.description).toMatch(/^45 min/);
    expect(shorter.pricing?.description).toMatch(/^45 minutes/);
    expect(shorter.pricing?.label).toBe("Single session");
  });

  test("a service kept off the pricing section stays off it", () => {
    const assessment = seed.services[0];
    const { pricing } = withDisplay(
      { ...single, name: "First session" },
      assessment,
      gym,
    );
    expect(pricing).toBeNull();
  });
});
