import { EmailLayout, EmailRows, EmailText } from "./layout";

export interface CoachNewBookingProps {
  brand: string;
  serviceName: string;
  when: string;
  amountPaid: string;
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
          ["Paid", amountPaid],
          ["Client", client.name],
          ["Email", client.email],
          ["Phone", client.phone],
          ["Goal", client.goal],
          ["Notes", client.notes || "None"],
        ]}
      />
    </EmailLayout>
  );
}
