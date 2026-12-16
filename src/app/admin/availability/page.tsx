import { AdminHeader } from "@/components/admin/admin-shell";
import { AvailabilityEditor } from "@/components/admin/availability/availability-editor";
import { TimeOff } from "@/components/admin/availability/time-off";
import { getAvailability } from "@/data/queries";

export default async function AvailabilityPage() {
  const { days, rules, timeOff } = await getAvailability();

  return (
    <>
      <AdminHeader kicker="Schedule" title="Availability">
        <div className="flex items-center gap-[10px] border border-line px-[14px] py-[10px] text-[14px]">
          <span
            aria-hidden="true"
            className="size-[8px] flex-none rounded-full bg-success"
          />
          Google Calendar synced · busy times blocked automatically
        </div>
      </AdminHeader>
      <AvailabilityEditor initialDays={days} initialRules={rules}>
        <TimeOff entries={timeOff} />
      </AvailabilityEditor>
    </>
  );
}
