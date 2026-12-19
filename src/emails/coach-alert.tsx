import { EmailLayout, EmailRows, EmailText } from "./layout";

export interface CoachAlertProps {
  brand: string;
  heading: string;
  text: string;
  rows: [term: string, value: string][];
}

/** Something about a payment the coach should know, or has to act on. */
export function CoachAlert({ brand, heading, text, rows }: CoachAlertProps) {
  return (
    <EmailLayout brand={brand} preview={text} heading={heading}>
      <EmailText>{text}</EmailText>
      <EmailRows rows={rows} />
    </EmailLayout>
  );
}
