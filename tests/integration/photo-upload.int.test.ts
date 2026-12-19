import sharp from "sharp";
import { afterEach, describe, expect, test } from "vitest";
import { deleteCoachPhoto, uploadCoachPhoto } from "@/data/photo-storage";

// Exercises the Storage side of the photo upload against the real local
// Supabase Storage service (port 54321 of the shared stack). It does NOT use
// the ephemeral DB — Storage is bound to the main `postgres` DB — so it uses a
// unique object path and cleans up after itself to stay collision-free.

const uploaded: string[] = [];

afterEach(async () => {
  while (uploaded.length) {
    const path = uploaded.pop();
    if (path) await deleteCoachPhoto(path);
  }
});

async function pngWithExif(): Promise<Buffer> {
  // A JPEG carrying EXIF; uploadCoachPhoto should re-encode and strip it.
  return sharp({
    create: {
      width: 24,
      height: 24,
      channels: 3,
      background: { r: 9, g: 9, b: 9 },
    },
  })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Software: "camera" } } })
    .toBuffer();
}

describe("uploadCoachPhoto stores a public, re-encoded image", () => {
  test("returns a public URL that serves a webp with EXIF stripped", async () => {
    const { url, path } = await uploadCoachPhoto(await pngWithExif(), {
      prefix: `test-${Date.now()}`,
    });
    uploaded.push(path);

    expect(url).toContain("/coach-photos/");

    const res = await fetch(url);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");

    const bytes = Buffer.from(await res.arrayBuffer());
    const meta = await sharp(bytes).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeFalsy();
  });

  test("rejects a non-image buffer before touching Storage", async () => {
    await expect(
      uploadCoachPhoto(Buffer.from("definitely not an image"), {
        prefix: "test-bad",
      }),
    ).rejects.toThrow();
  });
});
