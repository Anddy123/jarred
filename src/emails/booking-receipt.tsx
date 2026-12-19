import { EmailButton, EmailLayout, EmailRows, EmailText } from "./layout";

export interface BookingReceiptProps {
  brand: string;
  clientName: string;
  serviceName: string;
  when: string;
  where: string;
  /** Null for a session booked with credit already paid for. */
  amountPaid: string | null;
  cancellationHours: number;
  /** False when the time was gone by the time the payment arrived. */
  slotKept: boolean;
  /** One-time sign-in link, or null if it couldn't be made. */
  signInUrl: string | null;
  /** True when the booking is the kickoff call of a new subscription. */
  subscription?: boolean;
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
  subscription = false,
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
          ? `Hi ${clientName}, your ${subscription ? "subscription has started and your kickoff call" : "session"} is confirmed.`
          : `Hi ${clientName}, your payment went through, but ${when} was no longer free. Your ${subscription ? "kickoff call" : "session"} is still yours: your coach will contact you to set a new time.`}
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
          ...(amountPaid ? ([["Paid", amountPaid]] as [string, string][]) : []),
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
      {subscription && (
        <EmailText>
          Your subscription renews every month until you cancel. You can cancel
          or change your card from your client portal.
        </EmailText>
      )}
      {slotKept && (
        <EmailText>
          Free rescheduling up to {cancellationHours} hours before your session.
        </EmailText>
      )}
    </EmailLayout>
  );
}
