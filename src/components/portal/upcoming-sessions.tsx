import { MonoLabel } from "@/components/ui/mono-label";
import type { ClientSession } from "@/data/booking/sessions";

/** Everything the client has booked, soonest first. */
export function UpcomingSessions({ sessions }: { sessions: ClientSession[] }) {
  return (
    <section
      aria-label="Upcoming sessions"
      className="mt-[12px] border border-line p-[16px]"
    >
      <MonoLabel as="div" size="sm">
        Upcoming sessions
      </MonoLabel>
      <ul className="mt-[8px] flex flex-col">
        {sessions.map((session) => (
          <li
            key={session.id}
            className="border-b border-line py-[12px] last:border-b-0 last:pb-0"
          >
            <div className="text-[16px] font-bold">
              {session.dayLabel} · {session.timeLabel}
            </div>
            <div className="mt-[4px] text-[14px] text-muted">
              {session.serviceName} · {session.minutes} min · {session.where}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
