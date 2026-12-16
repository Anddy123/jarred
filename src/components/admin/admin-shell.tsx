import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { BrandMark } from "@/components/brand-mark";
import { MonoLabel } from "@/components/ui/mono-label";
import { AdminNav } from "./admin-nav";

export function AdminShell({
  brand,
  children,
}: {
  brand: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-wrap">
      <aside className="flex flex-[1_1_220px] flex-col gap-[24px] border-r border-line bg-bg-sunken px-[14px] py-[24px]">
        <div className="flex items-center justify-between px-[10px]">
          <BrandMark brand={brand} className="text-[26px]" />
          <MonoLabel
            size="sm"
            className="border border-line-strong px-[6px] py-[3px]"
          >
            Coach
          </MonoLabel>
        </div>
        <AdminNav />
        <div className="mt-auto flex flex-col gap-[8px] px-[10px]">
          <Link
            href="/"
            className="press py-[11px] text-[14px] text-muted"
          >
            View live site ↗
          </Link>
          <SignOutButton className="press type-label-sm self-start text-muted [--press-scale:0.95] [--press-time:140ms] hover:text-text" />
        </div>
      </aside>
      <main className="min-w-0 flex-[999_1_560px] px-[clamp(20px,3vw,40px)] pt-[32px] pb-[64px]">
        {children}
      </main>
    </div>
  );
}

export function AdminHeader({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-[16px]">
      <div>
        <MonoLabel as="div" size="sm">
          {kicker}
        </MonoLabel>
        <h1 className="mt-[8px] type-display text-[56px] font-black">
          {title}
        </h1>
      </div>
      {children}
    </div>
  );
}
