"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CACHE_TAGS } from "@/data/cache-tags";
import {
  ContentValidationError,
  parseContentInput,
} from "@/data/content-input";
import { saveContent, setSitePhotoUrl } from "@/data/mutations";
import { PhotoInputError, parsePhotoUpload } from "@/data/photo-input";
import { uploadCoachPhoto } from "@/data/photo-storage";
import { NotOwnerError, requireOwner } from "@/lib/auth/owner";
import { ImageValidationError } from "@/lib/images";

// Server actions for the admin content editor. Every action is owner-gated and
// Zod-validated at the boundary (a server action is reachable by raw POST, so
// the proxy/layout can't be trusted to guard it). All writes use the
// service-role path (DB connection + lib/supabase/admin), which is server-only.

export interface ActionResult {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  photoUrl?: string;
}

function revalidateContent() {
  // The public homepage and the admin editor both read site_content /
  // testimonials through tagged caches; expire those, then refresh the paths.
  updateTag(CACHE_TAGS.content);
  revalidatePath("/");
  revalidatePath("/admin/content");
}

export async function saveContentAction(
  _prev: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireOwner();

    // React adds its own "$ACTION_…" fields to a server-action form; everything
    // else must be a field the strict content schema knows.
    const raw = Object.fromEntries(
      Array.from(formData.entries()).filter(
        ([key, value]) => typeof value === "string" && !key.startsWith("$ACTION"),
      ),
    );
    const edits = parseContentInput(raw);
    await saveContent(edits);
    revalidateContent();
    return { ok: true, message: "Changes published." };
  } catch (error) {
    if (error instanceof ContentValidationError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of error.issues) fieldErrors[issue.field] = issue.message;
      return { ok: false, message: error.message, fieldErrors };
    }
    if (error instanceof NotOwnerError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

export async function uploadPhotoAction(
  _prev: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireOwner();

    const { target, file } = parsePhotoUpload(formData);

    const buffer = Buffer.from(await file.arrayBuffer());
    const { url } = await uploadCoachPhoto(buffer, { prefix: target.slot });
    await setSitePhotoUrl(target, url);
    revalidateContent();
    return { ok: true, message: "Photo updated.", photoUrl: url };
  } catch (error) {
    if (error instanceof PhotoInputError || error instanceof ImageValidationError) {
      return { ok: false, message: error.message };
    }
    if (error instanceof NotOwnerError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}
