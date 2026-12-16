import { expect, test } from "vitest";
import * as seed from "@/data/seed";
import {
  rowToAvailability,
  rowToPromoCode,
  rowToService,
  rowToSiteContent,
  rowToTestimonial,
  rowToTimeOffEntry,
  toServiceRow,
  toSiteContentRow,
} from "./mappers";

// The mappers are the pure DB-free seam: given a plain DB row (already the
// shape `postgres` returns), they must reproduce the exact `types.ts` object
// the UI renders — and the insert-side mappers must round-trip back.

test("a service row maps back to its seed object exactly", () => {
  const service = seed.services[0];
  const row = toServiceRow(service, 0);
  expect(rowToService(row)).toEqual(service);
});

test("a service with null pricing round-trips the null", () => {
  const assessment = seed.services.find((s) => s.pricing === null)!;
  const row = toServiceRow(assessment, 0);
  expect(row.pricing).toBeNull();
  expect(rowToService(row)).toEqual(assessment);
});

test("a promo code row maps to its seed object", () => {
  const promo = seed.promoCodes[0];
  const row = { ...promo, sort: 0 };
  expect(rowToPromoCode(row)).toEqual(promo);
});

test("a testimonial row maps to its seed object including null photo", () => {
  const t = seed.testimonials[0];
  const row = { ...t, photoUrl: null, published: true, sort: 0 };
  expect(rowToTestimonial(row)).toEqual(t);
});

test("the site content row round-trips the whole SiteContent shape", () => {
  const row = toSiteContentRow(seed.siteContent);
  expect(rowToSiteContent(row)).toEqual(seed.siteContent);
});

test("availability maps days/rules/timeOff, with timeOff coming from its own rows", () => {
  const row = {
    id: "default",
    days: seed.availability.days,
    rules: seed.availability.rules,
    slotTimes: seed.slotTimes,
    bookedSlots: seed.bookedSlots,
    minimumNoticeHours: seed.minimumNoticeHours,
  };
  const timeOffRows = seed.availability.timeOff.map((entry, i) => ({
    id: `t${i}`,
    dates: entry.dates,
    reason: entry.reason,
    sort: i,
  }));
  expect(rowToAvailability(row, timeOffRows)).toEqual(seed.availability);
});

test("a time_off row maps to a {dates, reason} entry", () => {
  const entry = seed.availability.timeOff[0];
  const row = { id: "t0", dates: entry.dates, reason: entry.reason, sort: 0 };
  expect(rowToTimeOffEntry(row)).toEqual(entry);
});
