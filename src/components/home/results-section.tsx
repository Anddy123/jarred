import { Card } from "@/components/ui/card";
import { MonoLabel } from "@/components/ui/mono-label";
import { PictureSlot } from "@/components/ui/picture-slot";
import { SectionHeading } from "@/components/ui/section-heading";
import type { Testimonial } from "@/data/types";

export function ResultsSection({
  testimonials,
}: {
  testimonials: Testimonial[];
}) {
  return (
    <section id="results" className="site-wrap pt-[128px]">
      <SectionHeading className="mb-[48px]">
        Real clients.
        <br />
        <span className="text-accent">Real numbers.</span>
      </SectionHeading>
      <div className="scroll-rise grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-[16px]">
        {testimonials.map((testimonial) => (
          <Card key={testimonial.id} as="figure">
            <PictureSlot
              src={testimonial.photoUrl}
              alt="Client photo"
              placeholder="Client photo"
              sizes="(min-width: 1024px) 420px, 100vw"
              className="aspect-4/3"
            />
            <div className="p-[28px]">
              <div className="type-display text-[40px] font-extrabold text-accent">
                {testimonial.result}
              </div>
              <blockquote className="mt-[14px] mb-[20px] text-[17px] leading-[1.55]">
                “{testimonial.quote}”
              </blockquote>
              <MonoLabel as="figcaption">{testimonial.attribution}</MonoLabel>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
