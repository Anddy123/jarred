import type { PromoCode } from "@/data/types";
import { cn } from "@/lib/utils";
import { cellClass, DataTable } from "./data-table";

const columns = [
  { label: "Code", width: "28%" },
  { label: "Discount", width: "24%" },
  { label: "Uses", width: "24%" },
  { label: "Expires", width: "24%" },
];

export function PromoCodes({ codes }: { codes: PromoCode[] }) {
  return (
    <>
      <h2 className="mt-[40px] mb-[14px] text-[20px] font-bold">Promo codes</h2>
      <DataTable label="Promo codes" columns={columns}>
        {codes.map((promo) => (
          <tr key={promo.code} className="group/row">
            <th
              scope="row"
              className={cn(cellClass, "font-mono font-semibold")}
            >
              {promo.code}
            </th>
            <td className={cellClass}>{promo.discount}</td>
            <td className={cn(cellClass, "text-muted")}>{promo.uses}</td>
            <td className={cn(cellClass, "text-muted")}>{promo.expires}</td>
          </tr>
        ))}
      </DataTable>
    </>
  );
}
