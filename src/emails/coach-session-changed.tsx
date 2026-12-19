import { EmailLayout, EmailRows, EmailText } from "./layout";

export type SessionChange =
  | {
      kind: "cancelled";
      when: string;
      credit: "returned" | "used" | "none";
    }
  | { kind: "moved"; was: string; when: string; by: "coach" | "client" };

export interface CoachSessionChangedProps {
  brand: string;
  serviceName: string;
  client: { name: string; email: string; phone: string };
  change: SessionChange;
}

const creditText = {
  returned: "The session went back on their balance.",
  used: "It was inside the late-cancel window, so the session counts as used.",
  none: "It wasn't booked with a session, so there was nothing to give back.",
};

/** To the coach, after a client cancels or a session moves. */
export function CoachSessionChanged({
  brand,
  serviceName,
  client,
  change,
}: CoachSessionChangedProps) {
  const cancelled = change.kind === "cancelled";
  return (
    <EmailLayout
      brand={brand}
      preview={`${client.name} · ${serviceName} · ${change.when}`}
      heading={cancelled ? "Session cancelled" : "Session moved"}
    >
      <EmailText>
        {cancelled
          ? `${client.name} cancelled this session, and the time is open again.`
          : change.by === "client"
            ? `${client.name} moved this session to a new time.`
            : `You moved ${client.name}'s session to a new time.`}
      </EmailText>
      <EmailRows
        rows={[
          ["Service", serviceName],
          ...(cancelled
            ? ([["Was", change.when]] as [string, string][])
            : ([
                ["Now", change.when],
                ["Was", change.was],
              ] as [string, string][])),
          ["Client", client.name],
          ["Email", client.email],
          ["Phone", client.phone],
        ]}
      />
      {cancelled && <EmailText>{creditText[change.credit]}</EmailText>}
    </EmailLayout>
  );
}
