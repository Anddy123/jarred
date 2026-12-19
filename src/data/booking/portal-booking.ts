import "server-only";
import { getDb, schema } from "@/db";
import type { ClientRecord } from "../clients";
import { listPurchaseBalances, pickPurchaseToSpend } from "./balance";
import { expireDeadHolds, lockCalendar, slotIsOpen } from "./calendar";
import { whyNoCredit, type NoCreditReason } from "./credit-rules";

const MINUTE = 60_000;

export type SpendCreditResult =
  | { ok: true; bookingId: string }
  | {
      ok: false;
      /** expires-first: there is credit, but it lapses before the session. */
      reason: NoCreditReason | "expires-first" | "slot-taken";
    };

/**
 * Books a session with credit the client already has. Which purchase pays for
 * it, and so what kind of session it is, follows from the time.
 */
export async function bookWithCredit(
  client: ClientRecord,
  startsAt: Date,
  now = new Date(),
): Promise<SpendCreditResult> {
  return getDb().transaction(async (tx): Promise<SpendCreditResult> => {
    await lockCalendar(tx);
    await expireDeadHolds(tx, now);

    const purchase = await pickPurchaseToSpend(tx, {
      clientId: client.id,
      startsAt,
      now,
    });
    if (!purchase) {
      const purchases = await listPurchaseBalances(client.id, now, tx);
      return {
        ok: false,
        reason: whyNoCredit(purchases, now) ?? "expires-first",
      };
    }

    const { minutes } = purchase;
    if (!(await slotIsOpen(tx, startsAt, { now, minutes }))) {
      return { ok: false, reason: "slot-taken" };
    }

    const [row] = await tx
      .insert(schema.bookings)
      .values({
        clientId: client.id,
        purchaseId: purchase.purchaseId,
        serviceId: purchase.serviceId,
        contactName: client.name ?? client.email,
        contactEmail: client.email,
        contactPhone: client.phone ?? "",
        goal: "",
        startsAt,
        endsAt: new Date(startsAt.getTime() + minutes * MINUTE),
        status: "confirmed",
        createdAt: now,
      })
      .returning({ id: schema.bookings.id });
    return { ok: true, bookingId: row.id };
  });
}
