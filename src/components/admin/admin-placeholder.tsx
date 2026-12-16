import { AdminHeader } from "./admin-shell";

export function AdminPlaceholder({
  kicker,
  title,
}: {
  kicker: string;
  title: string;
}) {
  return (
    <>
      <AdminHeader kicker={kicker} title={title} />
      <p className="mt-[28px] border border-line p-[24px] text-[15px] text-muted">
        This screen hasn’t been designed yet.
      </p>
    </>
  );
}
