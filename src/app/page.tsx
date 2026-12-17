import type { Metadata } from "next";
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

export async function generateMetadata(): Promise<Metadata> {
  const { brand, hero } = await getSiteContent();
  return {
    title: `${brand} · ${hero.kicker}`,
    description: hero.subheadline,
  };
}

export default async function Home() {
  const [site, services, testimonials, nextSlot, cancellationHours] =
    await Promise.all([
      getSiteContent(),
      getLiveServices(),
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
        <TrainingOptions services={services} gymName={site.gymName} />
        <HowItWorks />
        <PortalPreview />
        <ResultsSection testimonials={testimonials} />
        <CoachSection coach={site.coach} location={site.location} />
        <PricingSection
          services={services}
          cancellationHours={cancellationHours}
        />
        <FaqSection faqs={site.faqs} />
        <FinalCta />
      </main>
      <SiteFooter brand={site.brand} location={site.location} />
    </>
  );
}
