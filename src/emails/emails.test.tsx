import { render } from "@react-email/components";
import { expect, test } from "vitest";
import { BookingReceipt } from "./booking-receipt";
import { CoachNewBooking } from "./coach-new-booking";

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
