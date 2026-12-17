import { expect, test } from "vitest";
import { firstName, initials } from "./person-name";

test.each([
  ["Jordan Smith", "Jordan", "JS"],
  ["  maria del  carmen ", "maria", "MC"],
  ["Cher", "Cher", "C"],
  ["Élodie Ñandú", "Élodie", "ÉÑ"],
])("%s", (name, first, letters) => {
  expect(firstName(name)).toBe(first);
  expect(initials(name, "x@example.com")).toBe(letters);
});

test.each([null, "  "])("without a name, the email's first letter", (name) => {
  expect(firstName(name)).toBeNull();
  expect(initials(name, "jo@example.com")).toBe("J");
});
