import "server-only";
import { getDb, schema } from "@/db";
import { AVAILABILITY_ID } from "@/db/mappers";
import {
  availabilitySaveSchema,
  toAvailabilityWrite,
  type AvailabilitySavePayload,
} from "./availability-write";

// The service-role write path for admin availability edits. `import
// "server-only"` keeps this out of any client bundle. Writes go through the
// same `getDb()` connection the read seam uses: locally and in tests that is
// the Postgres superuser via DATABASE_URL, which bypasses RLS — so the
// public/coach RLS split added in #1 is unchanged (no new coach-write policy
// is required; see the migration note). A Supabase coach JWT path, if ever
// added, would need the coach-write policy documented in this ticket's
// migration.

// Persists a validated availability payload: one availability row (upserted on
// the constant id) plus a full replace of the time_off rows. Returns nothing;
// callers read it back through queries.ts.
export async function persistAvailability(
  payload: AvailabilitySavePayload,
): Promise<void> {
  // Validate again at the DB boundary so this module is safe to call directly
  // (integration tests, future callers) without trusting the caller.
  const parsed = availabilitySaveSchema.parse(payload);
  const write = toAvailabilityWrite(parsed);
  const db = getDb();

  await db.transaction(async (tx) => {
    await tx
      .insert(schema.availability)
      .values({
        id: AVAILABILITY_ID,
        days: write.availability.days,
        rules: write.availability.rules,
        // slot_times and booked_slots are engine inputs owned elsewhere; the
        // admin screen does not edit them, so leave them to onConflict's
        // untouched columns by only updating the editable ones.
        slotTimes: [],
        bookedSlots: [],
        minimumNoticeHours: write.availability.minimumNoticeHours,
      })
      .onConflictDoUpdate({
        target: schema.availability.id,
        set: {
          days: write.availability.days,
          rules: write.availability.rules,
          minimumNoticeHours: write.availability.minimumNoticeHours,
        },
      });

    await tx.delete(schema.timeOff);
    if (write.timeOff.length > 0) {
      await tx.insert(schema.timeOff).values(
        write.timeOff.map((entry) => ({
          id: `timeoff-${entry.sort}`,
          dates: entry.dates,
          reason: entry.reason,
          sort: entry.sort,
        })),
      );
    }
  });
}
