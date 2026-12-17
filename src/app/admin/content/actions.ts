"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CACHE_TAGS } from "@/data/cache-tags";
import {
  ContentValidationError,
  parseContentInput,
} from "@/data/content-input";
import { saveContent, type PhotoTarget, setSitePhotoUrl } from "@/data/mutations";
import { uploadCoachPhoto } from "@/data/photo-storage";
import { NotOwnerError, requireOwner } from "@/lib/auth/owner";
import { ImageValidationError } from "@/lib/images";

// Server actions for the admin content editor. Every action is owner-gated and
// Zod-validated at the boundary (a server action is reachable by raw POST, so
// the proxy/layout can't be trusted to guard it). All writes use the
// service-role path (DB connection + supabase-admin), which is server-only.

export interface ActionResult {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  photoUrl?: string;
}

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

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

    const raw = Object.fromEntries(
      Array.from(formData.entries()).filter(
        ([, value]) => typeof value === "string",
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

function parsePhotoTarget(formData: FormData): PhotoTarget {
  const slot = formData.get("slot");
  if (slot === "hero" || slot === "coach") return { slot };
  if (slot === "testimonial") {
    const testimonialId = formData.get("testimonialId");
    if (typeof testimonialId === "string" && testimonialId) {
      return { slot: "testimonial", testimonialId };
    }
  }
  throw new ImageValidationError("Unknown photo slot.");
}

export async function uploadPhotoAction(
  _prev: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireOwner();

    const target = parsePhotoTarget(formData);
    const file = formData.get("photo");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, message: "Choose a photo to upload." };
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return { ok: false, message: "That image is larger than 8 MB." };
    }
    if (!ALLOWED_MIME.has(file.type)) {
      return { ok: false, message: "Use a JPEG, PNG, WebP or AVIF image." };
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const { url } = await uploadCoachPhoto(buffer, { prefix: target.slot });
    await setSitePhotoUrl(target, url);
    revalidateContent();
    return { ok: true, message: "Photo updated.", photoUrl: url };
  } catch (error) {
    if (error instanceof ImageValidationError) {
      return { ok: false, message: error.message };
    }
    if (error instanceof NotOwnerError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}
