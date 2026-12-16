import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { ButtonLink } from "@/components/ui/button";

const links = [
  { href: "#train", label: "Training" },
  { href: "#how", label: "How it works" },
  { href: "#pricing", label: "Pricing" },
  { href: "#results", label: "Results" },
];

export function SiteHeader({ brand }: { brand: string }) {
  return (
    <header className="border-b border-line">
      <div className="site-wrap flex flex-wrap items-center justify-between gap-[20px] py-[16px]">
        <a href="#top" className="-my-[8px] py-[8px]">
          <BrandMark brand={brand} className="text-[30px]" />
        </a>
        <nav
          aria-label="Main"
          className="flex flex-wrap gap-[28px] text-[15px] font-medium"
        >
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="-my-[14px] py-[14px] fine-hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-[8px]">
          <Link
            prefetch={false}
            href="/portal"
            className="-my-[1px] px-[16px] py-[14px] text-[15px] font-medium text-muted"
          >
            Client login
          </Link>
          <ButtonLink
            prefetch={false}
            href="/book"
            size="none"
            className="relative px-[20px] py-[13px] text-[15px] after:absolute after:inset-x-0 after:-inset-y-[2px]"
          >
            Book a session
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
