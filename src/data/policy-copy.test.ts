import { expect, test } from "vitest";
import { fillCancellationHours, fillPackExpiry } from "./policy-copy";

test("{hours} becomes the late-cancel window wherever it appears", () => {
  expect(
    fillCancellationHours("Cancel up to {hours} hours before ({hours}h).", 48),
  ).toBe("Cancel up to 48 hours before (48h).");
});

test("copy without the placeholder is shown as written", () => {
  expect(fillCancellationHours("Call me to cancel.", 24)).toBe(
    "Call me to cancel.",
  );
});

test("{days} becomes the pack expiry, as a range when packs differ", () => {
  const note = "Packs expire {days} days after purchase";
  expect(fillPackExpiry(note, [60])).toBe("Packs expire 60 days after purchase");
  expect(fillPackExpiry(note, [60, 30, 60])).toBe(
    "Packs expire 30–60 days after purchase",
  );
});

test("the pack expiry note is hidden when no pack on sale expires", () => {
  expect(fillPackExpiry("Packs expire {days} days after purchase", [])).toBeNull();
  expect(fillPackExpiry("Packs expire after two months", [0])).toBeNull();
  expect(fillPackExpiry("Packs expire after two months", [60])).toBe(
    "Packs expire after two months",
  );
});
