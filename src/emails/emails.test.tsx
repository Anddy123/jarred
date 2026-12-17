import { render } from "@react-email/components";
import { expect, test } from "vitest";
import { BookingCancelled } from "./booking-cancelled";
import { BookingReceipt } from "./booking-receipt";
import { BookingRescheduled } from "./booking-rescheduled";
import { CoachSessionChanged } from "./coach-session-changed";
import { CoachAlert } from "./coach-alert";
import { CoachNewBooking } from "./coach-new-booking";
import { SessionsCancelled } from "./sessions-cancelled";

const shared = {
  brand: "Brand",
  serviceName: "1:1 Training session",
  when: "Thu, Dec 17 at 9:00 AM",
  amountPaid: "$95",
};

test("the receipt says what was booked and links to the portal", async () => {
  const html = await render(
    <BookingReceipt
      {...shared}
      clientName="Jordan"
      where="The Gym"
      cancellationHours={24}
      slotKept
      signInUrl="https://example.com/auth/confirm?token_hash=abc"
      loginUrl="https://example.com/login"
    />,
  );
  expect(html).toContain("Thu, Dec 17 at 9:00 AM");
  expect(html).toContain("$95");
  expect(html).toContain(
    'href="https://example.com/auth/confirm?token_hash=abc"',
  );
});

test("what a guest typed is escaped in the coach's email", async () => {
  const html = await render(
    <CoachNewBooking
      {...shared}
      slotKept
      client={{
        name: '<img src="x">',
        email: "a@example.com",
        phone: "6025550100",
        goal: "Lose fat",
        notes: "<script>alert(1)</script>",
      }}
    />,
  );
  expect(html).not.toContain("<script>alert");
  expect(html).not.toContain('<img src="x">');
  expect(html).toContain("&lt;script&gt;");
});

test("a session booked with credit shows no price and no empty goal", async () => {
  const html = await render(
    <CoachNewBooking
      {...shared}
      amountPaid={null}
      slotKept
      client={{
        name: "Jordan",
        email: "a@example.com",
        phone: "6025550100",
        goal: "",
        notes: "",
      }}
    />,
  );
  expect(html).not.toContain("Paid");
  expect(html).not.toContain("Goal");
});

test("the cancellation email says what happened to the session credit", async () => {
  const email = (credit: "returned" | "used" | "none") =>
    render(
      <BookingCancelled
        brand="Brand"
        serviceName="8-session pack"
        when="Thu, Dec 17 at 9:00 AM"
        clientName="<b>Jordan</b>"
        credit={credit}
        useBefore="Fri, Feb 5"
        portalUrl="https://example.com/portal"
      />,
    );
  const returned = await email("returned");
  expect(returned).toContain("Thu, Dec 17 at 9:00 AM");
  expect(returned).toContain("back on your balance");
  expect(returned).toContain("before Fri, Feb 5");
  expect(returned).not.toContain("<b>Jordan");
  expect(await email("used")).toContain("still counts as used");
  expect(await email("none")).not.toMatch(/balance|counts as used/);
});

test("the client's email lists every session a refund cancelled", async () => {
  const html = await render(
    <SessionsCancelled
      brand="Brand"
      clientName="Jordan"
      serviceName="8 sessions"
      cancelled={["Thu, Dec 17 at 9:00 AM", "Fri, Dec 18 at 10:00 AM"]}
      bookUrl="https://example.com/book"
    />,
  );
  expect(html).toContain("Thu, Dec 17 at 9:00 AM");
  expect(html).toContain("Fri, Dec 18 at 10:00 AM");
  expect(html).toContain('href="https://example.com/book"');
});

test("a coach alert escapes the client's name", async () => {
  const html = await render(
    <CoachAlert
      brand="Brand"
      heading="Refund failed"
      text="It didn't go through."
      rows={[["Client", "<b>Jordan</b>"]]}
    />,
  );
  expect(html).toContain("&lt;b&gt;Jordan");
});

test("a client's own cancellation says so, and why a late one is used", async () => {
  const html = await render(
    <BookingCancelled
      brand="Brand"
      serviceName="8-session pack"
      when="Thu, Dec 17 at 9:00 AM"
      clientName="Jordan"
      credit="used"
      useBefore={null}
      portalUrl="https://example.com/portal"
      by="client"
    />,
  );
  expect(html).toContain("you cancelled this session");
  expect(html).toContain("inside the late-cancel window");
  expect(html).not.toContain("your coach has cancelled");
});

test("the moved email gives the old and new times, escaped", async () => {
  const html = await render(
    <BookingRescheduled
      brand="Brand"
      clientName="<b>Jordan</b>"
      serviceName="8-session pack"
      where="The Gym"
      was="Thu, Dec 17 at 9:00 AM"
      when="Fri, Dec 18 at 6:00 AM"
      by="coach"
      portalUrl="https://example.com/portal"
    />,
  );
  expect(html).toContain("Fri, Dec 18 at 6:00 AM");
  expect(html).toContain("Thu, Dec 17 at 9:00 AM");
  expect(html).toContain("your coach has moved");
  expect(html).not.toContain("<b>Jordan");
});

test("the coach hears what a client's cancellation did to the credit", async () => {
  const html = await render(
    <CoachSessionChanged
      brand="Brand"
      serviceName="8-session pack"
      client={{ name: "Jordan", email: "j@example.com", phone: "602" }}
      change={{
        kind: "cancelled",
        when: "Thu, Dec 17 at 9:00 AM",
        credit: "returned",
      }}
    />,
  );
  expect(html).toContain("Jordan cancelled this session");
  expect(html).toContain("went back on their balance");
});
