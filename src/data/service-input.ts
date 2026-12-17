import { z } from "zod";
import type { Service, ServiceType } from "./types";

// What the pricing form may save, and the copy the site shows for it. Shared by
// the form and the server action, so no server imports here.

export const SERVICE_LIMITS = {
  name: 60,
  description: 120,
  priceCents: 10_000_000,
  sessions: 100,
  expiryDays: 730,
} as const;

/** Stripe refuses a smaller charge in US dollars. */
export const MIN_LIVE_PRICE_CENTS = 50;

export const SESSION_MINUTES = [30, 45, 60, 90] as const;
export const SERVICE_BADGES = [
  "Most popular",
  "Best value",
  "Start here",
] as const;

const count = (label: string, max: number) =>
  z
    .int(`${label} must be a whole number.`)
    .min(0, `${label} can't be negative.`)
    .max(max, `${label} can't be more than ${max}.`);

const noControlCharacters = /^\P{Cc}*$/u;

const sessionsProblem = (type: ServiceType, sessions: number) => {
  if (type === "single" && sessions !== 1) {
    return "A single session includes exactly 1 session.";
  }
  if (type === "sub" && sessions !== 0) {
    return "A subscription has no session count. Set sessions to 0.";
  }
  if ((type === "pack" || type === "group") && sessions < 2) {
    return "A pack includes at least 2 sessions.";
  }
  return null;
};

export const serviceSaveSchema = z
  .strictObject({
    id: z.string().min(1).max(100),
    /** True for a service the coach just added. Its id is a uuid from the form. */
    create: z.boolean(),
    name: z
      .string()
      .trim()
      .min(1, "Give the service a name.")
      .max(
        SERVICE_LIMITS.name,
        `Keep the name under ${SERVICE_LIMITS.name} characters.`,
      )
      .regex(
        noControlCharacters,
        "The name has characters that can't be used.",
      ),
    type: z.enum(["single", "pack", "group", "sub"]),
    priceCents: z
      .int("The price must be in whole cents.")
      .min(0, "The price can't be negative.")
      .max(SERVICE_LIMITS.priceCents, "The price can't be over $100,000."),
    sessions: count("Sessions", SERVICE_LIMITS.sessions),
    minutes: z.literal([...SESSION_MINUTES]),
    expiryDays: count("Expiry days", SERVICE_LIMITS.expiryDays),
    badge: z.enum(["", ...SERVICE_BADGES]),
    description: z
      .string()
      .transform((value) => value.replace(/\s+/g, " ").trim())
      .pipe(
        z
          .string()
          .max(
            SERVICE_LIMITS.description,
            `Keep the description under ${SERVICE_LIMITS.description} characters.`,
          )
          .regex(
            noControlCharacters,
            "The description has characters that can't be used.",
          ),
      ),
    live: z.boolean(),
  })
  .superRefine((service, context) => {
    const refuse = (path: string, message: string) =>
      context.addIssue({ code: "custom", path: [path], message });

    const problem = sessionsProblem(service.type, service.sessions);
    if (problem) refuse("sessions", problem);
    if (service.live && service.priceCents < MIN_LIVE_PRICE_CENTS) {
      refuse("priceCents", "A service on the site must cost at least $0.50.");
    }
    if (service.create && !z.uuid().safeParse(service.id).success) {
      refuse("id", "That new service can't be saved. Reload and try again.");
    }
  });

export type ServiceInput = z.infer<typeof serviceSaveSchema>;

type Facts = Pick<
  Service,
  "name" | "type" | "sessions" | "minutes" | "badge" | "description"
>;
type Display = Pick<Service, "booking"> & {
  pricing: NonNullable<Service["pricing"]>;
};

const ctas: Record<ServiceType, string> = {
  single: "Book one",
  pack: "Buy pack",
  group: "Buy pack",
  sub: "Subscribe",
};

const units: Record<ServiceType, (sessions: number) => string> = {
  single: () => "per session",
  pack: (sessions) => `${sessions} sessions`,
  group: (sessions) => `per person · ${sessions} sessions`,
  sub: () => "per month",
};

/** Standard copy for a service, stating every fact the form holds. */
function standardDisplay(service: Facts, gym: string): Display {
  const { name, type, sessions, minutes, badge, description } = service;
  const pricingCopy: Record<ServiceType, string[]> = {
    single: [`${minutes} minutes.`, description],
    pack: [`${sessions} sessions.`, description],
    group: [description, `Sold in packs of ${sessions} sessions.`],
    sub: [description],
  };
  return {
    booking: {
      tag: badge,
      description: (type === "sub"
        ? [description]
        : [`${minutes} min`, description]
      )
        .filter(Boolean)
        .join(" · "),
      unit: units[type](sessions),
      where: type === "sub" ? "Video call" : gym,
    },
    pricing: {
      label: name,
      description: pricingCopy[type].filter(Boolean).join(" "),
      cta: ctas[type],
    },
  };
}

/** Keeps a line of copy unless the facts behind it changed. */
function refresh<T extends Record<string, string>>(
  current: T,
  before: T,
  after: T,
): T {
  return Object.fromEntries(
    Object.keys(after).map((key) => [
      key,
      before[key] === after[key] ? current[key] : after[key],
    ]),
  ) as T;
}

/**
 * The copy to store with a saved service. Some services have hand-written copy,
 * so an edit only rewrites the lines that state what changed. A service without
 * a pricing card (the assessment) doesn't gain one.
 */
export function withDisplay(
  next: Facts,
  current: Service | null,
  gym: string,
): Pick<Service, "booking" | "pricing"> {
  const after = standardDisplay(next, gym);
  if (!current) return after;
  const before = standardDisplay(current, gym);
  return {
    booking: refresh(current.booking, before.booking, after.booking),
    pricing:
      current.pricing &&
      refresh(current.pricing, before.pricing, after.pricing),
  };
}
