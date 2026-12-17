import { EmailButton, EmailLayout, EmailRows, EmailText } from "./layout";

export interface BookingReceiptProps {
  brand: string;
  clientName: string;
  serviceName: string;
  when: string;
  where: string;
  amountPaid: string;
  cancellationHours: number;
  /** False when the time was gone by the time the payment arrived. */
  slotKept: boolean;
  /** One-time sign-in link, or null if it couldn't be made. */
  signInUrl: string | null;
  loginUrl: string;
}

export function BookingReceipt({
  brand,
  clientName,
  serviceName,
  when,
  where,
  amountPaid,
  cancellationHours,
  slotKept,
  signInUrl,
  loginUrl,
}: BookingReceiptProps) {
  return (
    <EmailLayout
      brand={brand}
      preview={
        slotKept ? `${serviceName}, ${when}` : "We need to find you a new time"
      }
      heading={slotKept ? "You're booked." : "Payment received."}
    >
      <EmailText>
        {slotKept
          ? `Hi ${clientName}, your session is confirmed.`
          : `Hi ${clientName}, your payment went through, but ${when} was no longer free. Your session is still yours: your coach will contact you to set a new time.`}
      </EmailText>
      <EmailRows
        rows={[
          ["Service", serviceName],
          ...(slotKept
            ? ([
                ["When", `${when} (Arizona time)`],
                ["Where", where],
              ] as [string, string][])
            : []),
          ["Paid", amountPaid],
        ]}
      />
      <EmailButton href={signInUrl ?? loginUrl}>
        Open your client portal
      </EmailButton>
      <EmailText>
        {signInUrl
          ? `The button signs you in once. After that, or if it has expired, sign in at ${loginUrl} with this email address.`
          : "Sign in with this email address. There is no password."}
      </EmailText>
      {slotKept && (
        <EmailText>
          Free rescheduling up to {cancellationHours} hours before your session.
        </EmailText>
      )}
    </EmailLayout>
  );
}
