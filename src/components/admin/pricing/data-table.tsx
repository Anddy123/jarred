import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const cellClass =
  "border-b border-line px-[12px] py-[14px] text-left group-last/row:border-b-0";

interface Column {
  label: string;
  width: string;
}

export function DataTable({
  label,
  columns,
  className,
  children,
}: {
  label: string;
  columns: Column[];
  /** For the table, e.g. a wider min-w-* before it scrolls. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto border border-line">
      <table
        aria-label={label}
        className={cn(
          "w-full min-w-[600px] border-separate border-spacing-0 text-[14px]",
          className,
        )}
      >
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                style={{ width: column.width }}
                className="border-b border-line px-[12px] py-[14px] text-left type-label-sm text-muted"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
