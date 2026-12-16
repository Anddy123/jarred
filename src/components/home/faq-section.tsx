import { SectionHeading } from "@/components/ui/section-heading";
import type { Faq } from "@/data/types";

export function FaqSection({ faqs }: { faqs: Faq[] }) {
  return (
    <section className="site-wrap flex flex-wrap gap-[48px] pt-[128px]">
      <SectionHeading className="flex-[1_1_320px]">Questions</SectionHeading>
      <div className="min-w-0 flex-[2_1_560px] border-t border-line">
        {faqs.map((faq) => (
          <details key={faq.question} className="border-b border-line">
            <summary className="flex justify-between gap-[16px] py-[24px] text-[19px] font-semibold">
              {faq.question}
              <span aria-hidden="true" className="text-accent">
                +
              </span>
            </summary>
            <p className="-mt-[8px] pb-[24px] text-[16px] leading-[1.6] text-muted">
              {faq.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
