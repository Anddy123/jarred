import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { moveSession } from "@/app/admin/bookings/actions";
import { ReschedulePicker } from "@/components/book/reschedule-picker";
import { MonoLabel } from "@/components/ui/mono-label";
import { getUpcomingBooking } from "@/data/admin-bookings";
import { markTaken } from "@/data/booking/credit-rules";
import { getBookingDays, getSiteContent } from "@/data/queries";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Move a session" };

export const instant = false;

/** The coach moves any upcoming session, whatever the late-cancel window. */
export default async function MoveBookingPage({
  params,
}: PageProps<"/admin/bookings/[id]/move">) {
  await requireOwner();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const booking = await getUpcomingBooking(id.data, new Date());
  if (!booking || booking.started) notFound();

  const [site, calendar] = await Promise.all([
    getSiteContent(),
    getBookingDays([booking.minutes], booking.id),
  ]);
  const currentLabel = `${booking.day} at ${booking.time}`;

  return (
    <>
      {/* The time picker's own heading is the page's h1. */}
      <MonoLabel as="div" size="sm">
        Move session · {booking.name} · {booking.service} · {booking.minutes}{" "}
        min
      </MonoLabel>
      <div className="mt-[20px] max-w-[560px]">
        <ReschedulePicker
          bookingId={booking.id}
          days={markTaken(calendar[booking.minutes], booking.startsAt)}
          currentLabel={currentLabel}
          instagram={site.instagram}
          move={moveSession}
          back={{ href: "/admin/bookings", label: "Back to bookings" }}
        />
      </div>
    </>
  );
}
