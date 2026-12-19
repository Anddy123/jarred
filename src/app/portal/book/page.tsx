import type { Metadata } from "next";
import { PortalNav } from "@/components/portal/portal-nav";
import { SessionBooking } from "@/components/portal/session-booking";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MonoLabel } from "@/components/ui/mono-label";
import { listPurchaseBalances } from "@/data/booking/balance";
import { sumBalances } from "@/data/booking/balance-rules";
import {
  creditDays,
  NO_CREDIT,
  whyNoCredit,
  type CreditDay,
} from "@/data/booking/credit-rules";
import { clientForSessionUser } from "@/data/clients";
import {
  getBookingDays,
  getCancellationHours,
  getSiteContent,
} from "@/data/queries";
import { formatSessionTime } from "@/data/schedule";
import { requireClient } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Book a session",
  robots: { index: false, follow: false },
};

// Auth-gated, and the open times must be current.
export const instant = false;

interface View {
  remaining: number;
  /** The times to pick from, or null with the reason there are none. */
  days: CreditDay[] | null;
  blocked: { title: string; text: string } | null;
  note: string | null;
}

async function readView(clientId: string | undefined): Promise<View> {
  const now = new Date();
  const purchases = clientId ? await listPurchaseBalances(clientId, now) : [];
  const { remaining } = sumBalances(purchases);
  const reason = whyNoCredit(purchases, now);
  if (reason) {
    return { remaining, days: null, blocked: NO_CREDIT[reason], note: null };
  }

  const lengths = new Set(
    purchases.filter((item) => item.remaining > 0).map((item) => item.minutes),
  );
  const { days, lastStart } = creditDays(
    purchases,
    await getBookingDays([...lengths]),
  );
  if (!lastStart) return { remaining, days, blocked: null, note: null };

  const { day, time } = formatSessionTime(lastStart);
  if (days.some((item) => item.slots.some((slot) => !slot.taken))) {
    const note = `Your sessions have to start before ${day} at ${time}, when they expire.`;
    return { remaining, days, blocked: null, note };
  }
  return {
    remaining,
    days: null,
    blocked: {
      title: "Sessions about to expire",
      text: `Your sessions expire ${day} at ${time}, and no time is open before then. Buy more to book a later one.`,
    },
    note: null,
  };
}

export default async function PortalBookPage() {
  const user = await requireClient();
  const client = await clientForSessionUser(user);
  const [{ remaining, days, blocked, note }, site, cancellationHours] =
    await Promise.all([
      readView(client?.id),
      getSiteContent(),
      getCancellationHours(),
    ]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <main className="flex-1 px-[20px] pt-[28px] pb-[20px]">
        <MonoLabel as="div" size="sm" className="mb-[12px]">
          {remaining === 1 ? "1 session left" : `${remaining} sessions left`}
        </MonoLabel>
        {note && (
          <p className="mb-[20px] text-[14px] leading-[1.5] text-muted">
            {note}{" "}
            <ButtonLink href="/book" variant="link" size="none">
              Buy more
            </ButtonLink>
          </p>
        )}
        <SessionBooking
          days={days}
          instagram={site.instagram}
          cancellationHours={cancellationHours}
        >
          {blocked && (
            <Card variant="panel" className="p-[20px]">
              <h1 className="type-display text-[38px] font-extrabold">
                {blocked.title}
              </h1>
              <p className="mt-[10px] text-[15px] leading-[1.5] text-muted">
                {blocked.text}
              </p>
              <ButtonLink href="/book" className="mt-[20px]">
                Buy more sessions
              </ButtonLink>
            </Card>
          )}
        </SessionBooking>
      </main>
      <PortalNav current="Book" />
    </div>
  );
}
