import type { Metadata } from "next";
import { Suspense } from "react";
import { PricingEditor } from "@/components/admin/pricing/pricing-editor";
import { PromoCodes } from "@/components/admin/pricing/promo-codes";
import { listPromoCodes } from "@/data/promos/list";
import { getAllServices } from "@/data/queries";

export const metadata: Metadata = { title: "Pricing & packages" };

async function StripePromoCodes() {
  return <PromoCodes {...await listPromoCodes()} />;
}

export default async function PricingPage() {
  return (
    <>
      <PricingEditor services={await getAllServices()} />
      <Suspense
        fallback={
          <p className="mt-[40px] text-[15px] text-muted">
            Loading promo codes…
          </p>
        }
      >
        <StripePromoCodes />
      </Suspense>
    </>
  );
}
