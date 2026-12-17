"use client";

import { useRef, useState } from "react";
import { ContactLinks } from "@/components/admin/contact-links";
import { cellClass, DataTable } from "@/components/admin/pricing/data-table";
import { Button, ButtonLink } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import type { UpcomingBooking } from "@/data/admin-bookings";
import { cn } from "@/lib/utils";
import { CancelDialog } from "./cancel-dialog";

const columns = [
  { label: "When", width: "16%" },
  { label: "Client", width: "26%" },
  { label: "Service", width: "18%" },
  { label: "Goal and notes", width: "26%" },
  { label: "Change", width: "14%" },
];

const fundingLabels = {
  pack: "From a pack",
  single: "Single session",
  none: "Included call",
};

export function BookingsTable({ bookings }: { bookings: UpcomingBooking[] }) {
  // The booking outlives `open`, so the dialog keeps its text while it closes.
  const [asked, setAsked] = useState<{ booking: UpcomingBooking; n: number }>();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  function ask(booking: UpcomingBooking, opener: HTMLElement) {
    openerRef.current = opener;
    setAsked((last) => ({ booking, n: (last?.n ?? 0) + 1 }));
    setNotice("");
    setOpen(true);
  }

  function cancelled(booking: UpcomingBooking, alreadyCancelled: boolean) {
    openerRef.current = noticeRef.current;
    setNotice(
      alreadyCancelled
        ? `${booking.name}'s session was already cancelled. Nothing changed.`
        : `Cancelled ${booking.name}, ${booking.day} at ${booking.time}.`,
    );
  }

  return (
    <>
      <p
        ref={noticeRef}
        role="status"
        tabIndex={-1}
        className="my-[14px] min-h-[20px] text-[14px] wrap-anywhere text-success"
      >
        {notice}
      </p>
      {bookings.length === 0 ? (
        <p className="border border-line p-[24px] text-[15px] text-muted">
          No upcoming sessions. New bookings show up here once they are paid
          for.
        </p>
      ) : (
        <DataTable
          label="Upcoming sessions"
          columns={columns}
          className="min-w-[860px]"
        >
          {bookings.map((booking) => (
            <tr key={booking.id} className="group/row align-top">
              <th scope="row" className={cellClass}>
                <div className="font-bold">{booking.day}</div>
                <div className="mt-[4px] font-normal">{booking.time}</div>
                <div className="mt-[4px] font-normal text-muted">
                  {booking.minutes} min
                </div>
              </th>
              <td className={cellClass}>
                <div className="font-semibold wrap-anywhere">
                  {booking.name}
                </div>
                <ContactLinks email={booking.email} phone={booking.phone} />
              </td>
              <td className={cellClass}>
                {booking.service}
                <MonoLabel as="div" size="sm" className="mt-[8px]">
                  {fundingLabels[booking.funding]}
                </MonoLabel>
              </td>
              <td className={cn(cellClass, "wrap-anywhere")}>
                {booking.goal}
                {booking.notes && (
                  <p className="mt-[6px] leading-[1.5] text-muted">
                    {booking.notes}
                  </p>
                )}
              </td>
              <td className={cellClass}>
                {booking.started ? (
                  <MonoLabel size="sm" tone="success">
                    In progress
                  </MonoLabel>
                ) : (
                  <div className="flex flex-wrap gap-[8px]">
                    <ButtonLink
                      href={`/admin/bookings/${booking.id}/move`}
                      variant="secondary"
                      size="sm"
                      aria-label={`Move ${booking.name}, ${booking.day} at ${booking.time}`}
                    >
                      Move
                    </ButtonLink>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-haspopup="dialog"
                      aria-label={`Cancel ${booking.name}, ${booking.day} at ${booking.time}`}
                      onClick={(event) => ask(booking, event.currentTarget)}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {asked && (
        <CancelDialog
          key={asked.n}
          booking={asked.booking}
          open={open}
          onOpenChange={setOpen}
          onCancelled={(already) => cancelled(asked.booking, already)}
          finalFocus={() => openerRef.current}
        />
      )}
    </>
  );
}
