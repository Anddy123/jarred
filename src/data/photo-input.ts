import { z } from "zod";

// Pure boundary validation for the admin photo upload: which slot the photo
// replaces, and whether the file is one we accept. No I/O, so it unit-tests
// directly; the server action maps PhotoInputError to its message.

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
export const PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

// Testimonial ids are the short numeric strings the seed writes ("1", "2", …).
const TESTIMONIAL_ID = /^\d{1,10}$/;

const targetSchema = z.discriminatedUnion("slot", [
  z.strictObject({ slot: z.literal("hero") }),
  z.strictObject({ slot: z.literal("coach") }),
  z.strictObject({
    slot: z.literal("testimonial"),
    testimonialId: z.string().regex(TESTIMONIAL_ID),
  }),
]);

const fileSchema = z
  .file({ error: "Choose a photo to upload." })
  .min(1, "Choose a photo to upload.")
  .max(MAX_UPLOAD_BYTES, "That image is larger than 8 MB.")
  .mime([...PHOTO_MIME_TYPES], "Use a JPEG, PNG, WebP or AVIF image.");

export type PhotoTarget = z.infer<typeof targetSchema>;

export class PhotoInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PhotoInputError";
  }
}

export function parsePhotoUpload(formData: FormData): {
  target: PhotoTarget;
  file: File;
} {
  const raw: Record<string, unknown> = { slot: formData.get("slot") };
  if (formData.has("testimonialId")) {
    raw.testimonialId = formData.get("testimonialId");
  }
  const target = targetSchema.safeParse(raw);
  if (!target.success) throw new PhotoInputError("Unknown photo slot.");

  const file = fileSchema.safeParse(formData.get("photo"));
  if (!file.success) {
    throw new PhotoInputError(file.error.issues[0].message);
  }
  return { target: target.data, file: file.data };
}
