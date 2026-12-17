import "server-only";
import { createElement } from "react";
import { getDb, schema } from "@/db";
import { CoachAlert, type CoachAlertProps } from "@/emails/coach-alert";
import { SessionsCancelled } from "@/emails/sessions-cancelled";
import { sendEmail } from "@/lib/email";
import { formatPrice } from "@/lib/format";
import { siteUrl } from "@/lib/site-url";
import { formatSessionTime } from "../schedule";

// Emails about money that moved outside the usual sale. Run them after commit.

/** What was refunded, and whose it was. */
export interface RefundedSale {
  serviceName: string;
  clientName: string | null;
  clientEmail: string;
}

interface RefundNotice {
  sale: RefundedSale;
  amountCents: number;
  /** Unique to this refund, so a retry doesn't send the email again. */
  key: string;
}

async function readBrand(): Promise<string> {
  const { siteContent } = schema;
  const [site] = await getDb()
    .select({ brand: siteContent.brand })
    .from(siteContent)
    .limit(1);
  return site?.brand ?? "";
}

async function alertCoach({
  subject,
  replyTo,
  idempotencyKey,
  ...content
}: Omit<CoachAlertProps, "brand"> & {
  subject: string;
  replyTo: string;
  idempotencyKey: string;
}): Promise<void> {
  const coach = process.env.OWNER_EMAIL;
  if (!coach) throw new Error("OWNER_EMAIL is not set");
  await sendEmail({
    to: coach,
    replyTo,
    subject,
    react: createElement(CoachAlert, { brand: await readBrand(), ...content }),
    idempotencyKey,
  });
}

const nameOf = (sale: RefundedSale) => sale.clientName ?? sale.clientEmail;

const rowsFor = (
  sale: RefundedSale,
  amountLabel: string,
  amountCents: number,
): [string, string][] => [
  ["Client", nameOf(sale)],
  ["Email", sale.clientEmail],
  ["Bought", sale.serviceName],
  [amountLabel, formatPrice(amountCents)],
];

const timeLabel = (startsAt: Date) => {
  const { day, time } = formatSessionTime(startsAt);
  return `${day} at ${time}`;
};

/** A full refund: the coach always hears, the client if a session went with it. */
export async function sendPurchaseRefunded({
  sale,
  amountCents,
  key,
  cancelled: startTimes,
}: RefundNotice & { cancelled: Date[] }): Promise<void> {
  const cancelled = startTimes.map(timeLabel);
  const toClient = async () => {
    if (cancelled.length === 0) return;
    await sendEmail({
      to: sale.clientEmail,
      subject:
        cancelled.length === 1
          ? `Session cancelled: ${cancelled[0]}`
          : `${cancelled.length} sessions cancelled`,
      react: createElement(SessionsCancelled, {
        brand: await readBrand(),
        clientName: nameOf(sale),
        serviceName: sale.serviceName,
        cancelled,
        bookUrl: `${siteUrl()}/book`,
      }),
      idempotencyKey: `refund-client-${key}`,
    });
  };
  const results = await Promise.allSettled([
    toClient(),
    alertCoach({
      subject: `Refunded: ${nameOf(sale)}, ${sale.serviceName}`,
      heading: "Purchase refunded",
      text: "The whole payment was refunded, so no more sessions can be booked with it. Any upcoming sessions listed here are cancelled and their times are open again.",
      rows: [
        ...rowsFor(sale, "Refunded", amountCents),
        ...cancelled.map((when): [string, string] => ["Cancelled", when]),
      ],
      replyTo: sale.clientEmail,
      idempotencyKey: `refund-coach-${key}`,
    }),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[refund] email not sent", result.reason);
    }
  }
}

export function sendPartialRefundAlert({
  sale,
  amountCents,
  key,
}: RefundNotice): Promise<void> {
  return alertCoach({
    subject: `Partial refund: ${nameOf(sale)}, ${sale.serviceName}`,
    heading: "Partial refund",
    text: "Part of this payment was refunded. Nothing changed on your calendar: the client keeps their sessions and bookings. Refunding the rest in Stripe takes them back.",
    rows: rowsFor(sale, "Refunded so far", amountCents),
    replyTo: sale.clientEmail,
    idempotencyKey: `partial-refund-${key}`,
  });
}

export function sendSubscriptionRefundAlert({
  sale,
  amountCents,
  key,
}: RefundNotice): Promise<void> {
  return alertCoach({
    subject: `Subscription payment refunded: ${nameOf(sale)}`,
    heading: "Subscription still running",
    text: "A subscription payment was refunded, but that doesn't end the subscription. The client keeps their programming and will be charged again next month. To end both, cancel the subscription in Stripe.",
    rows: rowsFor(sale, "Refunded", amountCents),
    replyTo: sale.clientEmail,
    idempotencyKey: `subscription-refund-${key}`,
  });
}

export function sendRefundFailedAlert({
  sale,
  amountCents,
  key,
  restored,
}: RefundNotice & { restored: boolean }): Promise<void> {
  return alertCoach({
    subject: `Refund failed: ${nameOf(sale)}`,
    heading: "Refund failed",
    text: `This refund didn't reach the client, and Stripe returned the money to you. ${
      restored
        ? "Their unused sessions can be booked again, but the bookings the refund cancelled stay cancelled. Try the refund again in Stripe, or contact the client to set new times."
        : "Try it again in Stripe, or contact the client to pay them another way."
    }`,
    rows: rowsFor(sale, "Not refunded", amountCents),
    replyTo: sale.clientEmail,
    idempotencyKey: `refund-failed-${key}`,
  });
}

export function sendDoubleSubscriptionAlert({
  client,
  subscriptionIds,
}: {
  client: { name: string | null; email: string };
  subscriptionIds: string[];
}): Promise<void> {
  const name = client.name ?? client.email;
  return alertCoach({
    subject: `Two subscriptions: ${name}`,
    heading: "Charged twice a month",
    text: "This client has more than one running subscription and is charged for each. Nothing was cancelled or refunded. In Stripe, cancel the one they don't need and refund its payment.",
    rows: [
      ["Client", name],
      ["Email", client.email],
      ...subscriptionIds.map((id): [string, string] => ["Subscription", id]),
    ],
    replyTo: client.email,
    idempotencyKey: `double-subscription-${subscriptionIds.toSorted().join("-")}`,
  });
}
