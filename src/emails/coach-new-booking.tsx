import { EmailLayout, EmailRows, EmailText } from "./layout";

export interface CoachNewBookingProps {
  brand: string;
  serviceName: string;
  when: string;
  /** Null for a session booked with credit already paid for. */
  amountPaid: string | null;
  slotKept: boolean;
  client: {
    name: string;
    email: string;
    phone: string;
    goal: string;
    notes: string;
  };
}

export function CoachNewBooking({
  brand,
  serviceName,
  when,
  amountPaid,
  slotKept,
  client,
}: CoachNewBookingProps) {
  return (
    <EmailLayout
      brand={brand}
      preview={`${client.name} · ${serviceName} · ${when}`}
      heading={slotKept ? "New booking" : "Paid, but needs a new time"}
    >
      {!slotKept && (
        <EmailText>
          The payment arrived after the hold on this time ran out, and the time
          is taken. Nothing is on your calendar for this client. They keep the
          session they paid for, so contact them to set a new time.
        </EmailText>
      )}
      <EmailRows
        rows={[
          ["Service", serviceName],
          [slotKept ? "When" : "Asked for", when],
          ...(amountPaid ? ([["Paid", amountPaid]] as [string, string][]) : []),
          ["Client", client.name],
          ["Email", client.email],
          ["Phone", client.phone],
          // Only the public booking form asks for a goal.
          ...(client.goal
            ? ([["Goal", client.goal]] as [string, string][])
            : []),
          ["Notes", client.notes || "None"],
        ]}
      />
    </EmailLayout>
  );
}
