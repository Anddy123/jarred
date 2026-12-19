"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/bookings", label: "Bookings" },
  { href: "/admin/clients", label: "Clients" },
  { href: "/admin/plans", label: "Workout plans" },
  { href: "/admin/pricing", label: "Pricing & packages" },
  { href: "/admin/availability", label: "Availability" },
  { href: "/admin/content", label: "Site content" },
  { href: "/admin/payments", label: "Payments & payouts" },
  { href: "/admin/settings", label: "Settings" },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin"
      className="flex flex-col gap-[2px] text-[15px] font-medium"
    >
      {items.map((item) => {
        const current = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "press px-[10px] py-[11px]",
              current
                ? "bg-surface-2 text-accent"
                : "text-muted fine-hover:text-text",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
