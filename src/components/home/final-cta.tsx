import { Arrow, ButtonLink } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/section-heading";

export function FinalCta() {
  return (
    <section className="mt-[128px] bg-accent text-bg">
      <div className="site-wrap flex flex-wrap items-end justify-between gap-[32px] py-[clamp(56px,8vw,112px)]">
        <SectionHeading className="max-w-[900px] text-[clamp(56px,8vw,128px)]">
          The hardest session to book is the first one.
        </SectionHeading>
        <ButtonLink
          prefetch={false}
          href="/book"
          size="none"
          className="bg-bg px-[32px] py-[20px] text-[18px] text-text focus-visible:outline-bg"
        >
          Book now <Arrow />
        </ButtonLink>
      </div>
    </section>
  );
}
