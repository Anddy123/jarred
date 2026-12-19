import { MonoLabel } from "@/components/ui/mono-label";

export function BookingSummary({
  serviceName,
  rows,
  total,
  cancellationHours,
}: {
  serviceName: string;
  rows: { term: string; value: string }[];
  total: string;
  cancellationHours: number;
}) {
  return (
    <aside className="box-content min-w-0 flex-[1_1_320px] border border-line bg-surface p-[28px] max-[460px]:box-border">
      <MonoLabel as="div">Summary</MonoLabel>
      <div className="mt-[14px] mb-[24px] type-display text-[36px] font-extrabold">
        {serviceName}
      </div>
      <dl className="flex flex-col text-[15px]">
        {rows.map((row) => (
          <div
            key={row.term}
            className="flex justify-between gap-[12px] border-t border-line py-[14px]"
          >
            <dt className="text-muted">{row.term}</dt>
            <dd className="text-right font-semibold">{row.value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-[12px] border-t border-line-strong pt-[18px] text-[18px] font-bold">
          <dt>Total</dt>
          <dd>{total}</dd>
        </div>
      </dl>
      <p className="mt-[24px] text-[13px] leading-[1.5] text-faint">
        Free rescheduling up to {cancellationHours} hours before your session
        from your client portal.
      </p>
    </aside>
  );
}
