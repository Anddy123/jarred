import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { ImageValidationError, processImage } from "./images";

// A tiny JPEG carrying EXIF metadata — the kind of thing a phone camera
// embeds (orientation, GPS, software tags). The transform must drop it.
async function jpegWithExif(): Promise<Buffer> {
  return sharp({
    create: {
      width: 8,
      height: 8,
      channels: 3,
      background: { r: 255, g: 90, b: 31 },
    },
  })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Software: "secret-phone" } } })
    .toBuffer();
}

describe("processImage", () => {
  test("re-encodes to webp", async () => {
    const out = await processImage(await jpegWithExif());
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
  });

  test("strips EXIF metadata from the re-encoded image", async () => {
    const source = await jpegWithExif();
    // Sanity: the fixture really carries EXIF before processing.
    expect((await sharp(source).metadata()).exif).toBeTruthy();

    const out = await processImage(source);
    expect((await sharp(out).metadata()).exif).toBeFalsy();
  });

  test("downscales images wider than the max to fit the cap", async () => {
    const wide = await sharp({
      create: {
        width: 4000,
        height: 3000,
        channels: 3,
        background: { r: 0, g: 0, b: 0 },
      },
    })
      .jpeg()
      .toBuffer();

    const meta = await sharp(await processImage(wide)).metadata();
    expect(meta.width).toBeLessThanOrEqual(1600);
  });

  test("leaves small images at their own size (no upscaling)", async () => {
    const small = await sharp({
      create: {
        width: 100,
        height: 80,
        channels: 3,
        background: { r: 10, g: 10, b: 10 },
      },
    })
      .png()
      .toBuffer();

    const meta = await sharp(await processImage(small)).metadata();
    expect(meta.width).toBe(100);
  });

  test("rejects a buffer that is not a decodable image", async () => {
    await expect(
      processImage(Buffer.from("this is not an image")),
    ).rejects.toBeInstanceOf(ImageValidationError);
  });
});
