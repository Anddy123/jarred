import type { Metadata } from "next";
import { AdminHeader } from "@/components/admin/admin-shell";
import { ClientsTable } from "@/components/admin/clients-table";
import { PageLinks } from "@/components/admin/page-links";
import { MonoLabel } from "@/components/ui/mono-label";
import { listClients } from "@/data/admin-clients";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Clients" };

export const instant = false;

export default async function ClientsPage({
  searchParams,
}: PageProps<"/admin/clients">) {
  // Not left to the layout, which a client-side navigation doesn't run again.
  await requireOwner();
  const { page: requested } = await searchParams;
  const { rows, total, page, pages } = await listClients(
    requested,
    new Date(),
  );

  return (
    <>
      <AdminHeader kicker="People" title="Clients">
        <MonoLabel size="sm">{total} total</MonoLabel>
      </AdminHeader>
      <div className="mt-[28px]">
        <ClientsTable clients={rows} />
      </div>
      <PageLinks path="/admin/clients" page={page} pages={pages} />
    </>
  );
}
