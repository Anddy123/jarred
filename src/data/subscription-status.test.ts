import { expect, test } from "vitest";
import { subscriptionLabel } from "./subscription-status";

const state = {
  status: "active",
  currentPeriodEnd: new Date("2027-01-11T06:30:00Z"),
  cancelAtPeriodEnd: false,
};

test.each([
  [{}, "Active"],
  [{ cancelAtPeriodEnd: true }, "Ends Sun, Jan 10"],
  [{ cancelAtPeriodEnd: true, currentPeriodEnd: null }, "Ending"],
  [{ status: "trialing" }, "Trial"],
  [{ status: "past_due" }, "Payment overdue"],
  [{ status: "unpaid" }, "Payment overdue"],
  [{ status: "paused" }, "Paused"],
  [{ status: "canceled" }, "Ended"],
  [{ status: "incomplete" }, "Not started"],
  [{ status: "incomplete_expired" }, "Not started"],
  [{ status: "some_new_status" }, "some new status"],
])("%j reads as %s", (patch, label) => {
  expect(subscriptionLabel({ ...state, ...patch })).toBe(label);
});
