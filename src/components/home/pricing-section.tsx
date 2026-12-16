import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MonoLabel } from "@/components/ui/mono-label";
import { SectionHeading } from "@/components/ui/section-heading";
import type { Service } from "@/data/types";
import { formatPrice, perSessionCents } from "@/lib/format";

function PricingCard({ service }: { service: Service }) {
  if (!service.pricing) return null;
  const { label, description, cta } = service.pricing;
  const featured = service.type === "pack";

  return (
    <Card
      variant={featured ? "featured" : "default"}
      className="flex flex-col gap-[16px] p-[28px]"
    >
      {featured && service.badge ? (
        <div className="flex justify-between gap-[8px]">
          <MonoLabel>{label}</MonoLabel>
          <MonoLabel tone="accent">{service.badge}</MonoLabel>
        </div>
      ) : (
        <MonoLabel>{label}</MonoLabel>
      )}
      <div className="type-display text-[56px] font-black">
        {formatPrice(service.priceCents)}
        {service.type === "sub" && (
          <span className="text-[24px] text-muted">/mo</span>
        )}
      </div>
      <p className="text-[15px] leading-[1.55] text-muted">
        {featured && `${formatPrice(perSessionCents(service))} per session. `}
        {description}
      </p>
      <ButtonLink
        prefetch={false}
        href="/book"
        variant={featured ? "primary" : "secondary"}
        size="none"
        aria-label={`${cta}: ${label}`}
        className="mt-auto p-[15px] font-bold"
      >
        {cta}
      </ButtonLink>
    </Card>
  );
}

export function PricingSection({
  services,
  cancellationHours,
}: {
  services: Service[];
  cancellationHours: number;
}) {
  const expiryDays = Math.max(
    0,
    ...services.map((service) => service.expiryDays),
  );
  const finePrint = [
    expiryDays > 0 && `Packs expire ${expiryDays} days after purchase`,
    `${cancellationHours}-hour cancellation policy`,
    "Secure checkout by Stripe",
  ].filter(Boolean);

  return (
    <section id="pricing" className="site-wrap pt-[128px]">
      <SectionHeading kicker="Pricing" className="mb-[48px]">
        Simple, upfront pricing
      </SectionHeading>
      <div className="scroll-rise grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-[16px]">
        {services.map((service) => (
          <PricingCard key={service.id} service={service} />
        ))}
      </div>
      <p className="mt-[20px] text-[14px] text-faint">
        {finePrint.join(" · ")}
      </p>
    </section>
  );
}
