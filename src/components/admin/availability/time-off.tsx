import { Button } from "@/components/ui/button";
import type { Availability } from "@/data/types";

export function TimeOff({ entries }: { entries: Availability["timeOff"] }) {
  return (
    <section aria-label="Time off" className="border border-line p-[24px]">
      <div className="mb-[12px] flex items-center justify-between gap-[12px]">
        <h2 className="text-[20px] font-bold">Time off</h2>
        <Button variant="secondary" size="sm">
          + Block dates
        </Button>
      </div>
      <ul>
        {entries.map((entry) => (
          <li
            key={entry.dates}
            className="flex justify-between gap-[12px] border-b border-line py-[14px] text-[15px] last:border-b-0"
          >
            <span>{entry.dates}</span>
            <span className="text-muted">{entry.reason}</span>
          </li>
        ))}
      </ul>
      <p className="mt-[12px] text-[13px] leading-[1.5] text-faint">
        Clients with sessions on blocked dates get an email asking them to pick
        a new time.
      </p>
    </section>
  );
}
