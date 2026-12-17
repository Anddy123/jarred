import { expect, test } from "vitest";
import { paginate } from "./pagination";

test("splits a list into pages", () => {
  expect(paginate("2", 51, 25)).toEqual({ page: 2, pages: 3, offset: 25 });
});

test("an empty list still has a first page", () => {
  expect(paginate(undefined, 0, 25)).toEqual({ page: 1, pages: 1, offset: 0 });
});

test("a page that has emptied falls back to the last one", () => {
  expect(paginate("3", 50, 25)).toEqual({ page: 2, pages: 2, offset: 25 });
});

test.each(["0", "-1", "1.5", "abc", "", "1e9", ["2", "3"]])(
  "%j in the address bar means the first page",
  (requested) => {
    expect(paginate(requested, 100, 25).page).toBe(1);
  },
);
