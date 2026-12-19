import { EmailButton, EmailLayout, EmailRows, EmailText } from "./layout";

export interface BookingRescheduledProps {
  brand: string;
  clientName: string;
  serviceName: string;
  where: string;
  /** "Thu, Dec 17 at 9:00 AM", Arizona time. */
  was: string;
  when: string;
  /** Who moved it. */
  by: "coach" | "client";
  portalUrl: string;
}

/** To the client, with the new time attached as a calendar update. */
export function BookingRescheduled({
  brand,
  clientName,
  serviceName,
  where,
  was,
  when,
  by,
  portalUrl,
}: BookingRescheduledProps) {
  return (
    <EmailLayout
      brand={brand}
      preview={`${serviceName}, now ${when}`}
      heading="Session moved."
    >
      <EmailText>
        {by === "client"
          ? `Hi ${clientName}, your session has a new time.`
          : `Hi ${clientName}, your coach has moved this session to a new time.`}
      </EmailText>
      <EmailRows
        rows={[
          ["Service", serviceName],
          ["Now", `${when} (Arizona time)`],
          ["Was", was],
          ["Where", where],
        ]}
      />
      <EmailText>
        It uses the same session as before. Questions? Reply to this email to
        reach your coach.
      </EmailText>
      <EmailButton href={portalUrl}>Open your client portal</EmailButton>
    </EmailLayout>
  );
}
