import { MonoLabel } from "@/components/ui/mono-label";
import { SectionHeading } from "@/components/ui/section-heading";

const features = [
  "Log weights and see your PRs climb",
  "Book and reschedule sessions yourself",
  "Track sessions left in your pack",
];

// Illustration only: a signed-in client's real workout lives on /portal.
const exercises = [
  { name: "Back squat", target: "4 × 6 · 185 lb", done: true },
  { name: "Romanian deadlift", target: "3 × 8 · 135 lb", done: true },
  { name: "Walking lunge", target: "3 × 12 · 40 lb", done: false },
  { name: "Plank", target: "3 × 45 s", done: false },
];

export function PortalPreview() {
  return (
    <section className="site-wrap pt-[128px]">
      <div className="flex flex-wrap items-center gap-[56px] border border-line bg-surface p-[clamp(28px,5vw,64px)]">
        <div className="min-w-0 flex-[1_1_440px]">
          <SectionHeading
            kicker="Client portal"
            className="text-[clamp(44px,5vw,72px)]"
          >
            Your program.
            <br />
            In your pocket.
          </SectionHeading>
          <p className="mt-[24px] mb-[32px] max-w-[460px] text-[17px] leading-[1.6] text-text-2">
            No PDFs, no spreadsheets. Open the portal at the gym and today’s
            workout is waiting — sets, reps, weights and video cues.
          </p>
          <ul className="flex flex-col gap-[14px] text-[16px]">
            {features.map((feature) => (
              <li key={feature} className="flex gap-[12px]">
                <MonoLabel
                  aria-hidden="true"
                  tone="accent"
                  className="pt-[3px]"
                >
                  →
                </MonoLabel>
                {feature}
              </li>
            ))}
          </ul>
        </div>
        <div className="box-content min-w-0 flex-[1_1_380px] border border-line bg-bg p-[28px] max-sm:box-border">
          <div className="flex items-baseline justify-between gap-[12px]">
            <MonoLabel>Week 3 · Day 2</MonoLabel>
            <MonoLabel tone="accent">2 / 4 done</MonoLabel>
          </div>
          <div className="mt-[12px] mb-[20px] type-display text-[36px] font-extrabold">
            Lower body — Strength
          </div>
          <div className="mb-[8px] h-[4px] bg-line">
            <div className="scroll-grow h-[4px] w-1/2 bg-accent" />
          </div>
          <ul className="flex flex-col">
            {exercises.map((exercise) => (
              <li
                key={exercise.name}
                className="flex justify-between gap-[12px] border-b border-line py-[16px] last:border-b-0"
              >
                <span className="font-semibold">{exercise.name}</span>
                <MonoLabel tone={exercise.done ? "muted" : "text"}>
                  {exercise.target}
                  {exercise.done && " ✓"}
                </MonoLabel>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
