import { EmailButton, EmailLayout, EmailRows, EmailText } from "./layout";

export interface SessionsCancelledProps {
  brand: string;
  clientName: string;
  serviceName: string;
  /** When each cancelled session was, soonest first. */
  cancelled: string[];
  bookUrl: string;
}

/** To the client, after a refund took their upcoming sessions with it. */
export function SessionsCancelled({
  brand,
  clientName,
  serviceName,
  cancelled,
  bookUrl,
}: SessionsCancelledProps) {
  const one = cancelled.length === 1;
  return (
    <EmailLayout
      brand={brand}
      preview={`Your payment for ${serviceName} was refunded`}
      heading={one ? "Session cancelled." : "Sessions cancelled."}
    >
      <EmailText>
        Hi {clientName}, your payment for {serviceName} was refunded, so{" "}
        {one ? "this session is" : "these sessions are"} cancelled.
      </EmailText>
      <EmailRows
        rows={cancelled.map((when) => ["Was", `${when} (Arizona time)`])}
      />
      <EmailButton href={bookUrl}>Book a new session</EmailButton>
    </EmailLayout>
  );
}
