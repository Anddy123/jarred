import { EmailButton, EmailLayout, EmailRows, EmailText } from "./layout";

export interface BookingCancelledProps {
  brand: string;
  clientName: string;
  serviceName: string;
  when: string;
  /** "none" when the booking had no credit, or it can't be spent any more. */
  credit: "returned" | "used" | "none";
  /** The last day to use a returned session. Null if it never expires. */
  useBefore: string | null;
  portalUrl: string;
  /** Who cancelled it. Leave out for the coach. */
  by?: "coach" | "client";
}

export function BookingCancelled({
  brand,
  clientName,
  serviceName,
  when,
  credit,
  useBefore,
  portalUrl,
  by = "coach",
}: BookingCancelledProps) {
  return (
    <EmailLayout
      brand={brand}
      preview={`${serviceName}, ${when}`}
      heading="Session cancelled."
    >
      <EmailText>
        {by === "client"
          ? `Hi ${clientName}, you cancelled this session.`
          : `Hi ${clientName}, your coach has cancelled this session.`}
      </EmailText>
      <EmailRows
        rows={[
          ["Service", serviceName],
          ["Was", `${when} (Arizona time)`],
        ]}
      />
      {credit === "returned" && (
        <EmailText>
          The session is back on your balance, so you can use it for another
          time{useBefore ? ` before ${useBefore}` : ""}.
        </EmailText>
      )}
      {credit === "used" && (
        <EmailText>
          {by === "client"
            ? "It was cancelled inside the late-cancel window, so this session still counts as used."
            : "This session still counts as used."}
        </EmailText>
      )}
      <EmailText>Questions? Reply to this email to reach your coach.</EmailText>
      <EmailButton href={portalUrl}>Open your client portal</EmailButton>
    </EmailLayout>
  );
}
