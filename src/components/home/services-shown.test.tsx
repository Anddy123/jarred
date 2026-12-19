import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ServicesUnavailable } from "@/components/book/services-unavailable";
import * as seed from "@/data/seed";
import type { Service } from "@/data/types";
import { PricingSection } from "./pricing-section";
import { TrainingOptions } from "./training-options";

// The homepage's sales sections and /book when the coach hides services.

vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: { prefetch?: boolean; href: string }) => {
    void prefetch;
    return <a {...props} />;
  },
}));

const text = (
  services: Service[],
  note = "Packs expire {days} days after purchase",
) =>
  renderToStaticMarkup(
    <>
      <TrainingOptions services={services} gymName="North Gym" />
      <PricingSection
        services={services}
        cancellationHours={24}
        packExpiryNote={note}
      />
    </>,
  )
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
const only = (...ids: string[]) =>
  seed.services.filter((service) => ids.includes(service.id));

test("every seeded service is sold three ways", () => {
  const page = text(seed.services);
  expect(page).toContain("Three ways to train");
  expect(page).toContain("60-minute private sessions");
  expect(page).toContain("Packs expire 60 days after purchase");
});

test("hidden services take their cards and counts with them", () => {
  const page = text(only("one-to-one", "online"));
  expect(page).toContain("Two ways to train");
  expect(page).not.toContain("Semi-Private");
  expect(page).not.toContain("Packs expire");
  expect(text(only("online"))).toContain("One way to train");
});

test("edited lengths and expiries are stated correctly", () => {
  const [single, pack] = only("one-to-one", "pack-8");
  const group = only("semi-private")[0];
  expect(text([{ ...single, minutes: 45 }])).toContain(
    "45-minute private sessions",
  );
  expect(text([single, { ...pack, minutes: 90 }])).not.toContain(
    "-minute private",
  );
  expect(text([{ ...pack, expiryDays: 30 }, group])).toContain(
    "Packs expire 30–60 days after purchase",
  );
});

test("the coach's pack expiry note is the fine print", () => {
  expect(
    text(only("pack-8"), "Unused sessions lapse after {days} days"),
  ).toContain("Unused sessions lapse after 60 days");
});

test("with nothing on sale both sections say so and keep their anchors", () => {
  const html = renderToStaticMarkup(
    <>
      <TrainingOptions services={[]} gymName="North Gym" />
      <PricingSection
        services={[]}
        cancellationHours={24}
        packExpiryNote="Packs expire {days} days after purchase"
      />
    </>,
  );
  expect(html).toContain('id="train"');
  expect(html).toContain('id="pricing"');
  expect(html).not.toContain("Three ways");
  expect(html.match(/Nothing is on sale right now/g)).toHaveLength(1);
});

test("the assessment alone still leaves the pricing section with a message", () => {
  expect(text(only("assessment"))).toContain("See what you can book");
});

test("/book without services points to the coach instead of failing", () => {
  const html = renderToStaticMarkup(
    <ServicesUnavailable brand="Brand" instagram="@coach" />,
  );
  expect(html).toContain("Booking is paused");
  expect(html).toContain("@coach");
});
