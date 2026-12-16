import type { Service, ServiceType } from "@/data/types";
import { formatPrice, perSessionCents } from "@/lib/format";

/** A service as the form edits it: number inputs stay strings so they can be empty. */
export interface Draft {
  id: string;
  name: string;
  type: ServiceType;
  price: string;
  sessions: string;
  minutes: string;
  expiryDays: string;
  badge: string;
  description: string;
  live: boolean;
  sold30d: number;
}

const typeLabels: Record<ServiceType, string> = {
  single: "Single session",
  pack: "Session pack",
  group: "Semi-private",
  sub: "Subscription",
};

export function toDraft(service: Service): Draft {
  return {
    id: service.id,
    name: service.name,
    type: service.type,
    price: String(service.priceCents / 100),
    sessions: String(service.sessions),
    minutes: String(service.minutes),
    expiryDays: String(service.expiryDays),
    badge: service.badge,
    description: service.description,
    live: service.live,
    sold30d: service.sold30d,
  };
}

export function newDraft(id: string): Draft {
  return {
    id,
    name: "New service",
    type: "single",
    price: "0",
    sessions: "1",
    minutes: "60",
    expiryDays: "0",
    badge: "",
    description: "",
    live: false,
    sold30d: 0,
  };
}

/** Keeps whole, non-negative numbers. */
export function wholeNumber(input: string) {
  return input
    .split(".")[0]
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "");
}

export function describe(draft: Draft) {
  const priceCents = Number(draft.price) * 100;
  const sessions = Number(draft.sessions);
  const expiryDays = Number(draft.expiryDays);
  const price = formatPrice(priceCents);
  const perSession =
    sessions > 1
      ? `$${Math.round(perSessionCents({ priceCents, sessions }) / 100)} per session`
      : "";
  const expiry =
    expiryDays > 0 ? `Expires ${expiryDays} days after purchase` : "";

  return {
    typeLabel: typeLabels[draft.type],
    price,
    rowPrice: draft.type === "sub" ? `${price}/mo` : price,
    unit:
      draft.type === "sub"
        ? "/mo"
        : draft.type === "single"
          ? ""
          : ` / ${sessions}`,
    finePrint:
      [perSession, expiry].filter(Boolean).join(" · ") ||
      `${draft.minutes} minutes`,
  };
}
