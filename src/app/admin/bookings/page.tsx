import type { Metadata } from "next";
import { AdminHeader } from "@/components/admin/admin-shell";
import { BookingsTable } from "@/components/admin/bookings/bookings-table";
import { PageLinks } from "@/components/admin/page-links";
import { MonoLabel } from "@/components/ui/mono-label";
import { listUpcomingBookings } from "@/data/admin-bookings";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Bookings" };

export const instant = false;

export default async function BookingsPage({
  searchParams,
}: PageProps<"/admin/bookings">) {
  // Not left to the layout, which a client-side navigation doesn't run again.
  await requireOwner();
  const { page: requested } = await searchParams;
  const { rows, total, page, pages } = await listUpcomingBookings(
    requested,
    new Date(),
  );

  return (
    <>
      <AdminHeader kicker="Schedule" title="Bookings">
        <MonoLabel size="sm">{total} upcoming · Arizona time</MonoLabel>
      </AdminHeader>
      <BookingsTable bookings={rows} />
      <PageLinks path="/admin/bookings" page={page} pages={pages} />
    </>
  );
}
