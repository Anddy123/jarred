import type { ClientListRow } from "@/data/admin-clients";
import { cn } from "@/lib/utils";
import { ContactLinks } from "./contact-links";
import { cellClass, DataTable } from "./pricing/data-table";

const columns = [
  { label: "Name", width: "20%" },
  { label: "Contact", width: "30%" },
  { label: "Sessions left", width: "16%" },
  { label: "Subscription", width: "16%" },
  { label: "Next session", width: "18%" },
];

const None = () => <span className="text-muted">None</span>;

export function ClientsTable({ clients }: { clients: ClientListRow[] }) {
  if (clients.length === 0) {
    return (
      <p className="border border-line p-[24px] text-[15px] text-muted">
        No clients yet. People show up here once they book or sign in.
      </p>
    );
  }
  return (
    <DataTable label="Clients" columns={columns} className="min-w-[820px]">
      {clients.map(
        ({ id, name, email, phone, balance, subscription, nextSession }) => (
          <tr key={id} className="group/row align-top">
            <th
              scope="row"
              className={cn(cellClass, "font-semibold wrap-anywhere")}
            >
              {name ?? <span className="font-normal text-muted">No name</span>}
            </th>
            <td className={cellClass}>
              {/* Lines the first link's text up with the name. */}
              <div className="-mt-[6px]">
                <ContactLinks email={email} phone={phone} />
              </div>
            </td>
            <td className={cellClass}>
              {balance.remaining > 0 ? (
                <>
                  <span className="font-bold">{balance.remaining}</span> of{" "}
                  {balance.sessions}
                </>
              ) : (
                <None />
              )}
            </td>
            <td className={cellClass}>{subscription ?? <None />}</td>
            <td className={cellClass}>
              {nextSession ? (
                `${nextSession.day} at ${nextSession.time}`
              ) : (
                <None />
              )}
            </td>
          </tr>
        ),
      )}
    </DataTable>
  );
}
