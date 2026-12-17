import { expect, test } from "vitest";
import { fillCancellationHours } from "./policy-copy";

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
