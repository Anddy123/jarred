import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { CoachSection } from "@/components/home/coach-section";
import { FaqSection } from "@/components/home/faq-section";
import { FinalCta } from "@/components/home/final-cta";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { Marquee } from "@/components/home/marquee";
import { PortalPreview } from "@/components/home/portal-preview";
import { PricingSection } from "@/components/home/pricing-section";
import { ResultsSection } from "@/components/home/results-section";
import { SiteFooter } from "@/components/home/site-footer";
import { SiteHeader } from "@/components/home/site-header";
import { TrainingOptions } from "@/components/home/training-options";
import {
  getCancellationHours,
  getLiveServices,
  getNextOpenSlot,
  getSiteContent,
  getTestimonials,
} from "@/data/queries";
import { fillCancellationHours } from "@/data/policy-copy";
import type { Service } from "@/data/types";

export async function generateMetadata(): Promise<Metadata> {
  const { brand, hero } = await getSiteContent();
  return {
    title: `${brand} · ${hero.kicker}`,
    description: hero.subheadline,
  };
}

// What the coach sells is read per request (from the "use cache" entry, which
// knows when it was read), not baked into the cached page. A page render that
// starts before a save and finishes after it is stored as fresh by Next's route
// cache, which stamps the entry when it is written; that kept showing a service
// list from before the save until the route revalidated.
async function LiveServices({
  children,
}: {
  children: (services: Service[]) => ReactNode;
}) {
  await connection();
  return children(await getLiveServices());
}

export default async function Home() {
  const [site, testimonials, nextSlot, cancellationHours] = await Promise.all([
    getSiteContent(),
    getTestimonials(),
    getNextOpenSlot(),
    getCancellationHours(),
  ]);

  return (
    <>
      <SiteHeader brand={site.brand} />
      <main>
        <Hero hero={site.hero} stats={site.stats} nextSlot={nextSlot} />
        <Marquee />
        <Suspense fallback={<div className="min-h-[900px]" />}>
          <LiveServices>
            {(services) => (
              <TrainingOptions services={services} gymName={site.gymName} />
            )}
          </LiveServices>
        </Suspense>
        <HowItWorks />
        <PortalPreview />
        <ResultsSection testimonials={testimonials} />
        <CoachSection coach={site.coach} location={site.location} />
        <Suspense fallback={<div className="min-h-[700px]" />}>
          <LiveServices>
            {(services) => (
              <PricingSection
                services={services}
                cancellationHours={cancellationHours}
                packExpiryNote={site.packExpiryNote}
              />
            )}
          </LiveServices>
        </Suspense>
        <FaqSection
          faqs={site.faqs.map((faq) => ({
            ...faq,
            answer: fillCancellationHours(faq.answer, cancellationHours),
          }))}
        />
        <FinalCta />
      </main>
      <SiteFooter brand={site.brand} location={site.location} />
    </>
  );
}
