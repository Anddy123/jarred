import type { Metadata } from "next";
import { PricingEditor } from "@/components/admin/pricing/pricing-editor";
import { PromoCodes } from "@/components/admin/pricing/promo-codes";
import { getAllServices, getPromoCodes } from "@/data/queries";

export const metadata: Metadata = { title: "Pricing & packages" };

export default async function PricingPage() {
  const [services, promoCodes] = await Promise.all([
    getAllServices(),
    getPromoCodes(),
  ]);

  return (
    <>
      <PricingEditor services={services} />
      <PromoCodes codes={promoCodes} />
    </>
  );
}
