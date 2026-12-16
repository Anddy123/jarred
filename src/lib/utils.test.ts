import { expect, test } from "vitest";
import { cn } from "@/lib/utils";

test("cn drops falsy values and lets later Tailwind classes win", () => {
  expect(cn("px-2 text-muted", false, { "px-4": true }, "text-accent")).toBe(
    "px-4 text-accent",
  );
});
