import { domAnimation, LazyMotion } from "motion/react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import type { BookingDay } from "@/data/types";
import { TimeStep } from "./time-step";

function day(id: string, taken: boolean[]): BookingDay {
  return {
    id,
    weekday: "Thu",
    day: 17,
    label: id,
    month: "December 2026",
    slots: taken.map((isTaken, index) => ({
      label: `${index + 8}:00 AM`,
      startsAt: `${id}-${index}`,
      taken: isTaken,
    })),
  };
}

const html = (days: BookingDay[]) =>
  renderToStaticMarkup(
    <LazyMotion features={domAnimation}>
      <TimeStep
        days={days}
        day={days[0]}
        startsAt={null}
        instagram="@coach"
        onSelectDay={() => {}}
        onSelectTime={() => {}}
      />
    </LazyMotion>,
  );

test("with nothing open in the whole window it points to the coach", () => {
  const page = html([day("a", [true, true]), day("b", [])]);
  expect(page).toContain("Fully booked");
  expect(page).toContain('href="https://www.instagram.com/coach"');
});

test("a closed day among open ones only says to try another", () => {
  const page = html([day("a", [true]), day("b", [false])]);
  expect(page).toContain("No open times on a. Try another day.");
  expect(page).not.toContain("Fully booked");
});
