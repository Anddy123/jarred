import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const items: { label: string; href: string; icon: ReactNode }[] = [
  {
    label: "Today",
    href: "/portal",
    icon: <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />,
  },
  {
    label: "Plan",
    href: "#",
    icon: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="1" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </>
    ),
  },
  {
    label: "Book",
    href: "/portal/book",
    icon: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="1" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </>
    ),
  },
  {
    label: "Progress",
    href: "#",
    icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  },
];

export function PortalNav({ current }: { current: "Today" | "Book" }) {
  return (
    <nav
      aria-label="Portal"
      className="sticky bottom-0 grid grid-cols-4 border-t border-line bg-bg px-[8px] pt-[8px] pb-[max(20px,env(safe-area-inset-bottom))]"
    >
      {items.map(({ label, href, icon }) => (
        <Link
          key={label}
          href={href}
          aria-current={label === current ? "page" : undefined}
          className={cn(
            "press flex flex-col items-center gap-[6px] py-[8px] [--press-scale:0.95] [--press-time:140ms]",
            label === current ? "text-accent" : "text-muted",
          )}
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            {icon}
          </svg>
          <span className="type-label-sm">{label}</span>
        </Link>
      ))}
    </nav>
  );
}
