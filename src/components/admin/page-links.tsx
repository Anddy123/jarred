import { ButtonLink } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import type { Page } from "@/lib/pagination";

/** Previous and next for a paged list. Nothing when it all fits on one page. */
export function PageLinks({
  path,
  page,
  pages,
}: Page & { path: "/admin/bookings" | "/admin/clients" }) {
  if (pages === 1) return null;
  const link = (to: number, label: string) =>
    to >= 1 && to <= pages ? (
      <ButtonLink
        href={{ pathname: path, query: { page: to } }}
        variant="secondary"
        size="sm"
      >
        {label}
      </ButtonLink>
    ) : null;

  return (
    <nav
      aria-label="Pages"
      className="mt-[20px] flex flex-wrap items-center gap-[14px]"
    >
      {link(page - 1, "Previous")}
      <MonoLabel size="sm">
        Page {page} of {pages}
      </MonoLabel>
      {link(page + 1, "Next")}
    </nav>
  );
}
