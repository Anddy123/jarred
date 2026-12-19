import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";

const linkClass = "-my-[15px] py-[15px]";

export function SiteFooter({
  brand,
  location,
}: {
  brand: string;
  location: string;
}) {
  return (
    <footer className="site-wrap flex flex-wrap justify-between gap-[24px] py-[48px] text-[14px] text-muted">
      <div>
        <BrandMark brand={brand} className="block text-[26px] text-text" />
        <div className="mt-[8px]">Personal training · {location}</div>
      </div>
      <div className="flex flex-wrap items-center gap-[24px]">
        <a href="#pricing" className={linkClass}>
          Pricing
        </a>
        <Link prefetch={false} href="/portal" className={linkClass}>
          Client login
        </Link>
        <a href="#top" className={linkClass}>
          Instagram
        </a>
        <a href="#top" className={linkClass}>
          Privacy
        </a>
        <span>© 2026 {brand}</span>
      </div>
    </footer>
  );
}
