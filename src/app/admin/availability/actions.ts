"use server";

import { revalidatePath, updateTag } from "next/cache";
import { persistAvailability } from "@/data/availability-write-db";
import { availabilitySaveSchema } from "@/data/availability-write";
import { CACHE_TAGS } from "@/data/cache-tags";
import { requireOwner } from "@/lib/auth/owner";

// Server action behind the "Save availability" button. It (1) gates the write
// to the owner, (2) strictly validates the payload with Zod, (3) persists via
// the service-role write path, then (4) revalidates the pages that read
// availability so clients see the new times immediately.

export interface SaveAvailabilityResult {
  ok: boolean;
  error?: string;
}

export async function saveAvailability(
  input: unknown,
): Promise<SaveAvailabilityResult> {
  try {
    await requireOwner();
  } catch {
    return { ok: false, error: "You must be signed in as the coach to save." };
  }

  const parsed = availabilitySaveSchema.safeParse(input);
  if (!parsed.success) {
    // Time off is the one free-text field, so say what is wrong with it.
    const timeOff = parsed.error.issues.find(
      (issue) => issue.path[0] === "timeOff",
    );
    return {
      ok: false,
      error: timeOff?.message ?? "Some availability settings are invalid.",
    };
  }

  try {
    await persistAvailability(parsed.data);
  } catch {
    return { ok: false, error: "Could not save availability. Try again." };
  }

  // These pages read availability; refresh them so saved hours/rules drive the
  // slots shown in /book, the homepage next-slot and the admin screen itself.
  updateTag(CACHE_TAGS.availability);
  revalidatePath("/admin/availability");
  revalidatePath("/book");
  revalidatePath("/");

  return { ok: true };
}
