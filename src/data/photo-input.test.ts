import { describe, expect, test } from "vitest";
import { parsePhotoUpload, PhotoInputError } from "./photo-input";

// The photo upload's boundary: which slot the photo goes to and whether the
// file is one the editor accepts. The server action maps PhotoInputError to
// its message, so these messages are what the coach sees.

const jpeg = (bytes = 10, type = "image/jpeg") =>
  new File([new Uint8Array(bytes)], "photo.jpg", { type });

function form(entries: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.append(key, value);
  return data;
}

function messageOf(data: FormData): string {
  try {
    parsePhotoUpload(data);
  } catch (error) {
    if (error instanceof PhotoInputError) return error.message;
    throw error;
  }
  throw new Error("expected the upload to be rejected");
}

describe("parsePhotoUpload", () => {
  test("accepts the hero, coach and a testimonial slot", () => {
    expect(parsePhotoUpload(form({ slot: "hero", photo: jpeg() })).target).toEqual({
      slot: "hero",
    });
    expect(parsePhotoUpload(form({ slot: "coach", photo: jpeg() })).target).toEqual({
      slot: "coach",
    });
    const upload = parsePhotoUpload(
      form({ slot: "testimonial", testimonialId: "2", photo: jpeg() }),
    );
    expect(upload.target).toEqual({ slot: "testimonial", testimonialId: "2" });
    expect(upload.file.size).toBe(10);
  });

  test("rejects an unknown slot or a malformed testimonial id", () => {
    expect(messageOf(form({ slot: "footer", photo: jpeg() }))).toBe(
      "Unknown photo slot.",
    );
    expect(messageOf(form({ slot: "testimonial", photo: jpeg() }))).toBe(
      "Unknown photo slot.",
    );
    for (const testimonialId of ["", "abc", "1; drop", "1".repeat(11)]) {
      expect(
        messageOf(form({ slot: "testimonial", testimonialId, photo: jpeg() })),
      ).toBe("Unknown photo slot.");
    }
    expect(
      messageOf(form({ slot: "hero", testimonialId: "1", photo: jpeg() })),
    ).toBe("Unknown photo slot.");
  });

  test("needs a non-empty file", () => {
    expect(messageOf(form({ slot: "hero" }))).toBe("Choose a photo to upload.");
    expect(messageOf(form({ slot: "hero", photo: "text" }))).toBe(
      "Choose a photo to upload.",
    );
    expect(messageOf(form({ slot: "hero", photo: jpeg(0) }))).toBe(
      "Choose a photo to upload.",
    );
  });

  test("caps the size at 8 MB", () => {
    expect(messageOf(form({ slot: "hero", photo: jpeg(8 * 1024 * 1024 + 1) }))).toBe(
      "That image is larger than 8 MB.",
    );
    expect(parsePhotoUpload(form({ slot: "hero", photo: jpeg(8 * 1024 * 1024) })).file.size).toBe(
      8 * 1024 * 1024,
    );
  });

  test("accepts only JPEG, PNG, WebP and AVIF", () => {
    expect(messageOf(form({ slot: "hero", photo: jpeg(10, "image/gif") }))).toBe(
      "Use a JPEG, PNG, WebP or AVIF image.",
    );
    for (const type of ["image/png", "image/webp", "image/avif"]) {
      expect(parsePhotoUpload(form({ slot: "hero", photo: jpeg(10, type) })).file.type).toBe(type);
    }
  });
});
