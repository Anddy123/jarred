import "server-only";
import { randomUUID } from "node:crypto";
import { processImage } from "@/lib/images";
import { COACH_PHOTOS_BUCKET, getSupabaseAdmin } from "@/lib/supabase/admin";

// Storage side of the photo-upload flow: re-encode (strip EXIF) then upload to
// the public coach-photos bucket with the service-role client. Server-only;
// the upload server action is the only caller. Returns both the public URL
// (persisted onto the content row) and the object path (for later cleanup).

export interface UploadCoachPhotoResult {
  url: string;
  path: string;
}

export async function uploadCoachPhoto(
  input: Buffer | Uint8Array,
  options: { prefix?: string } = {},
): Promise<UploadCoachPhotoResult> {
  // processImage throws ImageValidationError on a non-decodable buffer, so a
  // bad upload never reaches Storage.
  const webp = await processImage(input);

  const prefix = options.prefix ? `${options.prefix}/` : "";
  const path = `${prefix}${randomUUID()}.webp`;

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage
    .from(COACH_PHOTOS_BUCKET)
    .upload(path, webp, { contentType: "image/webp", upsert: false });
  if (error) {
    throw new Error(`Storage upload failed: ${error.message}`);
  }

  const { data } = supabase.storage.from(COACH_PHOTOS_BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, path };
}

export async function deleteCoachPhoto(path: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.storage.from(COACH_PHOTOS_BUCKET).remove([path]);
}
