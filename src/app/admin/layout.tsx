import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { getSiteContent } from "@/data/queries";

export const metadata: Metadata = {
  title: "Coach admin",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { brand } = await getSiteContent();
  return <AdminShell brand={brand}>{children}</AdminShell>;
}
