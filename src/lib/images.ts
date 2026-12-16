import sharp from "sharp";

// Pure image transform used by the photo-upload server action. Kept free of
// `server-only` and of any I/O so it can be unit-tested directly: it takes the
// raw uploaded bytes and returns clean, re-encoded bytes.
//
// Why re-encode at all: it both normalises the format we serve (webp) and, as a
// side effect of decoding-then-encoding, discards every metadata block the
// source carried — EXIF (incl. GPS), ICC, XMP. `.rotate()` applies the source
// orientation and then the re-encode drops the now-meaningless tag. We must NOT
// call `.withMetadata()`, which is the only way sharp copies EXIF forward.

export class ImageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageValidationError";
  }
}

export interface ProcessImageOptions {
  /** Longest-edge cap in pixels; images are never upscaled. */
  maxEdge?: number;
  /** webp quality 1-100. */
  quality?: number;
}

const DEFAULT_MAX_EDGE = 1600;
const DEFAULT_QUALITY = 82;

export async function processImage(
  input: Buffer | Uint8Array,
  options: ProcessImageOptions = {},
): Promise<Buffer> {
  const { maxEdge = DEFAULT_MAX_EDGE, quality = DEFAULT_QUALITY } = options;

  try {
    return await sharp(input)
      // Bake in the EXIF orientation, then let the re-encode drop the tag.
      .rotate()
      // `withoutEnlargement` keeps small images at their native size.
      .resize({
        width: maxEdge,
        height: maxEdge,
        fit: "inside",
        withoutEnlargement: true,
      })
      // No `.withMetadata()` → EXIF/ICC/XMP are stripped.
      .toFormat("webp", { quality })
      .toBuffer();
  } catch {
    throw new ImageValidationError(
      "The uploaded file could not be read as an image.",
    );
  }
}
