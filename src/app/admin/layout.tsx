import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireOwner } from "@/lib/auth/session";
import { getSiteContent } from "@/data/queries";

export const metadata: Metadata = {
  title: "Coach admin",
  robots: { index: false, follow: false },
};

// Auth-gated: this layout reads the session cookie (requireOwner), so it can't
// be prerendered. `instant = false` tells Next (with cacheComponents on) that
// this segment is allowed to block. See node_modules/next docs: route-segment-
// config/instant and messages/blocking-prerender-dynamic.
export const instant = false;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // Owner-only. Defense in depth alongside the proxy: this layout wraps every
  // /admin/* page, and each admin server action must re-check too (see 02/05).
  await requireOwner();
  const { brand } = await getSiteContent();
  return <AdminShell brand={brand}>{children}</AdminShell>;
}
