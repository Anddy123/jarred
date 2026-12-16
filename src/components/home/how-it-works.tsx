import { SectionHeading } from "@/components/ui/section-heading";
import { cn } from "@/lib/utils";

const steps = [
  {
    title: "Book online",
    body: "Pick a service and a time that works. Pay up front — no back-and-forth texting.",
    className: "border-r border-line pr-[28px]",
  },
  {
    title: "Assessment",
    body: "First session: movement screen, goals, injury history and baseline lifts.",
    className: "border-r border-line px-[28px]",
  },
  {
    title: "Get your plan",
    body: "Your program lands in your client portal, laid out week by week.",
    className: "border-r border-line px-[28px]",
  },
  {
    title: "Train & track",
    body: "Log every set. Your coach reviews the numbers and adjusts every week.",
    className: "pl-[28px]",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="site-wrap pt-[128px]">
      <SectionHeading kicker="How it works" className="mb-[56px]">
        Booked in two minutes.
        <br />
        Results in twelve weeks.
      </SectionHeading>
      <ol className="scroll-rise grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] border-t border-line">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className={cn(
              "pt-[32px] max-[520px]:border-r-0 max-[520px]:px-0",
              step.className,
            )}
          >
            <div
              aria-hidden="true"
              className={cn(
                "type-display text-[96px] font-black",
                index === steps.length - 1
                  ? "text-accent"
                  : "text-transparent [-webkit-text-stroke:1.5px_var(--color-line-hover)]",
              )}
            >
              0{index + 1}
            </div>
            <h3 className="mt-[20px] mb-[10px] text-[20px] font-bold">
              {step.title}
            </h3>
            <p
              className={cn(
                "text-[15px] leading-[1.6] text-muted",
                index === 0 && "mr-[16px]",
              )}
            >
              {step.body}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
