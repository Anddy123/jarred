import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Arrow, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MonoLabel } from "@/components/ui/mono-label";
import { SectionHeading } from "@/components/ui/section-heading";
import type { Service } from "@/data/types";
import { formatPrice, perSessionCents } from "@/lib/format";

const waysToTrain = ["One way", "Two ways", "Three ways"];

interface Option {
  label: string;
  title: string;
  description: string;
  points: string[];
  price: ReactNode;
  cta: string;
  featured?: boolean;
  badge?: string;
}

function Price({
  cents,
  unit,
  from,
}: {
  cents: number;
  unit: string;
  from?: boolean;
}) {
  return (
    <div>
      {from && (
        <>
          <MonoLabel>From</MonoLabel>{" "}
        </>
      )}
      <span className="text-[22px] font-bold">{formatPrice(cents)}</span>
      <span className="text-muted"> {unit}</span>
    </div>
  );
}

function buildOptions(services: Service[], gymName: string): Option[] {
  const oneToOne = services.filter(
    (service) =>
      service.id !== "assessment" &&
      (service.type === "single" || service.type === "pack"),
  );
  const semiPrivate = services.find((service) => service.type === "group");
  const online = services.find((service) => service.type === "sub");
  const options: Option[] = [];
  const lengths = new Set(oneToOne.map((service) => service.minutes));

  if (oneToOne.length > 0) {
    options.push({
      label: "01 — In-person",
      title: "1:1 Training",
      description: `Hands-on coaching at ${gymName}. Form, load and pace dialed in every rep.`,
      points: [
        lengths.size === 1
          ? `${[...lengths][0]}-minute private sessions`
          : "Private sessions",
        "Written program in your portal",
        "Early-morning and evening slots",
      ],
      price: (
        <Price
          from
          cents={Math.min(...oneToOne.map(perSessionCents))}
          unit="/session"
        />
      ),
      cta: "Book",
    });
  }

  if (semiPrivate) {
    options.push({
      label: "02 — Small group",
      title: "Semi-Private",
      description:
        "Train with 2–4 people at the same level. Same coaching, split cost, built-in accountability.",
      points: [
        "Bring a friend or join a group",
        "Individual plan for each person",
        "Session packs at a lower rate",
      ],
      price: <Price from cents={perSessionCents(semiPrivate)} unit="/person" />,
      cta: "Book",
      featured: true,
      badge: semiPrivate.badge,
    });
  }

  if (online) {
    options.push({
      label: "03 — Anywhere",
      title: "Online Coaching",
      description:
        "Your program on your phone, wherever you train. Log sets, send form videos, get adjustments weekly.",
      points: [
        "Custom weekly programming",
        "Form-check video reviews",
        "Weekly check-in with your coach",
      ],
      price: <Price cents={online.priceCents} unit="/month" />,
      cta: "Start",
    });
  }

  return options;
}

export function TrainingOptions({
  services,
  gymName,
}: {
  services: Service[];
  gymName: string;
}) {
  const options = buildOptions(services, gymName);
  // The header links here even when the coach has hidden everything.
  if (options.length === 0) return <div id="train" />;

  return (
    <section id="train" className="site-wrap pt-[112px]">
      <div className="mb-[48px] flex flex-wrap items-end justify-between gap-[24px]">
        <SectionHeading>
          {waysToTrain[options.length - 1]}
          <br />
          to train
        </SectionHeading>
        <p className="max-w-[420px] text-[17px] leading-[1.6] text-muted">
          Pick the level of coaching you need. You can switch any time — your
          plan and history come with you.
        </p>
      </div>
      <div className="scroll-rise grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-[16px]">
        {options.map((option) => (
          <Card
            key={option.title}
            variant={option.featured ? "featured" : "default"}
            className="flex flex-col gap-[20px] p-[32px]"
          >
            {option.badge ? (
              <div className="flex justify-between gap-[12px]">
                <MonoLabel>{option.label}</MonoLabel>
                <Badge>{option.badge}</Badge>
              </div>
            ) : (
              <MonoLabel>{option.label}</MonoLabel>
            )}
            <h3 className="type-display text-[44px] font-extrabold">
              {option.title}
            </h3>
            <p className="text-[16px] leading-[1.6] text-text-2">
              {option.description}
            </p>
            <ul className="flex flex-col gap-[10px] text-[15px]">
              {option.points.map((point) => (
                <li key={point}>
                  <span aria-hidden="true" className="text-accent">
                    +
                  </span>{" "}
                  {point}
                </li>
              ))}
            </ul>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-[12px] border-t border-line pt-[20px]">
              {option.price}
              <ButtonLink
                prefetch={false}
                href="/book"
                variant="link"
                size="none"
                aria-label={`${option.cta} ${option.title}`}
                className="-my-[2px] py-[14px]"
              >
                {option.cta} <Arrow />
              </ButtonLink>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
