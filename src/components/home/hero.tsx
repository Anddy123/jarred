import { Arrow, ButtonLink } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import { PictureSlot } from "@/components/ui/picture-slot";
import type { SiteContent } from "@/data/types";
import { cn } from "@/lib/utils";

const lineDelays = ["60ms", "140ms", "220ms"];

interface HeroProps {
  hero: SiteContent["hero"];
  stats: SiteContent["stats"];
  nextSlot: string | null;
}

export function Hero({ hero, stats, nextSlot }: HeroProps) {
  const lines = hero.headline.split("\n");

  return (
    <section
      id="top"
      className="site-wrap flex flex-wrap items-end gap-[56px] pt-[clamp(48px,7vw,96px)] pb-[72px]"
    >
      <div className="min-w-0 flex-[1_1_560px]">
        <MonoLabel as="p" tone="accent" className="rise mb-[28px]">
          {hero.kicker}
        </MonoLabel>
        <h1 className="type-display text-[clamp(64px,9vw,144px)] font-black">
          {lines.map((line, index) => (
            <span
              key={line}
              className={cn(
                "line-in",
                index === lines.length - 1 && "text-accent",
              )}
              style={{ animationDelay: lineDelays[index] ?? lineDelays[2] }}
            >
              {line}
            </span>
          ))}
        </h1>
        <p className="rise mt-[32px] max-w-[520px] text-[19px] leading-[1.55] text-text-2 [animation-delay:380ms]">
          {hero.subheadline}
        </p>
        <div className="rise mt-[36px] flex flex-wrap gap-[12px] [animation-delay:460ms]">
          <ButtonLink prefetch={false} href="/book" size="lg">
            {hero.cta} <Arrow />
          </ButtonLink>
          <a
            href="#pricing"
            className="press inline-block rounded-[2px] border border-line-strong px-[28px] py-[18px] text-[17px] font-semibold"
          >
            See pricing
          </a>
        </div>
        <dl className="rise mt-[44px] flex flex-wrap gap-[40px] border-t border-line pt-[24px] [animation-delay:560ms]">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col-reverse gap-[8px]">
              <dt className="type-label text-muted">{stat.label}</dt>
              <dd className="type-display text-[40px] font-extrabold">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="relative min-w-0 flex-[1_1_400px]">
        <div className="reveal [animation-delay:200ms]">
          <PictureSlot
            src={hero.photoUrl}
            alt="Trainer coaching a client"
            placeholder="Trainer coaching a client"
            sizes="(min-width: 1100px) 550px, 100vw"
            className="aspect-4/5"
          />
        </div>
        <div className="rise absolute bottom-[24px] left-0 flex items-center gap-[12px] border border-line bg-bg px-[18px] py-[14px] [animation-delay:900ms]">
          <span
            aria-hidden="true"
            className={cn(
              "size-[8px] rounded-full",
              nextSlot ? "pulse-dot bg-success" : "bg-warning",
            )}
          />
          <div>
            <MonoLabel as="div">Next open slot</MonoLabel>
            <div className="mt-[4px] text-[16px] font-semibold">
              {nextSlot ?? "Fully booked · new times soon"}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
