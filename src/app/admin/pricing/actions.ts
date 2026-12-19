"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { CACHE_TAGS } from "@/data/cache-tags";
import { promoIdSchema, promoInputSchema } from "@/data/promos/input";
import { createPromoCode, deactivatePromoCode } from "@/data/promos/write";
import { serviceSaveSchema } from "@/data/service-input";
import { archiveService, saveService } from "@/data/services-write";
import type { Service } from "@/data/types";
import { requireOwner } from "@/lib/auth/owner";

// Every action here is reachable by a raw POST, so each one checks for the coach
// and validates its input itself.

type Failure = { ok: false; error: string };

const NOT_COACH: Failure = {
  ok: false,
  error: "You must be signed in as the coach to do that.",
};

/** The first problem with a field, in the words written in its schema. */
function invalid(error: z.ZodError): Failure {
  const field = error.issues.find((issue) => issue.path.length > 0);
  return {
    ok: false,
    error: field?.message ?? "Some of those details are invalid.",
  };
}

async function isCoach(): Promise<boolean> {
  try {
    await requireOwner();
    return true;
  } catch {
    return false;
  }
}

/** Creates or updates a service, and shows the change on the homepage and /book. */
export async function saveServiceAction(
  input: unknown,
): Promise<{ ok: true; service: Service } | Failure> {
  if (!(await isCoach())) return NOT_COACH;

  const parsed = serviceSaveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  let service: Service | null;
  try {
    service = await saveService(parsed.data);
  } catch (error) {
    console.error("[pricing] could not save service", error);
    return { ok: false, error: "Could not save the service. Try again." };
  }
  if (!service) {
    return {
      ok: false,
      error: "That service no longer exists. Reload the page.",
    };
  }
  updateTag(CACHE_TAGS.services);
  return { ok: true, service };
}

export async function archiveServiceAction(
  id: unknown,
): Promise<{ ok: true } | Failure> {
  if (!(await isCoach())) return NOT_COACH;

  const parsed = z.string().min(1).max(100).safeParse(id);
  if (!parsed.success) return { ok: false, error: "Unknown service." };
  try {
    await archiveService(parsed.data);
  } catch (error) {
    console.error("[pricing] could not archive service", error);
    return { ok: false, error: "Could not archive the service. Try again." };
  }
  updateTag(CACHE_TAGS.services);
  return { ok: true };
}

/** Creates a discount code in Stripe that works at checkout straight away. */
export async function createPromoCodeAction(
  input: unknown,
): Promise<{ ok: true } | Failure> {
  if (!(await isCoach())) return NOT_COACH;

  const parsed = promoInputSchema(new Date()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await createPromoCode(parsed.data);
  // Even a failure can leave a row to look at.
  refresh();
  return result;
}

export async function deactivatePromoCodeAction(
  id: unknown,
): Promise<{ ok: true } | Failure> {
  if (!(await isCoach())) return NOT_COACH;

  const parsed = promoIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "Unknown code." };
  const result = await deactivatePromoCode(parsed.data);
  refresh();
  return result;
}
