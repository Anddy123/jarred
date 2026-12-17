import "server-only";
import type { ReactElement } from "react";
import { Resend } from "resend";

export interface Email {
  to: string;
  subject: string;
  /** A React Email component. React escapes every value, so never build HTML by hand. */
  react: ReactElement;
  replyTo?: string;
  attachments?: { filename: string; content: string; contentType: string }[];
  /** Stops Resend sending the same email twice. */
  idempotencyKey: string;
}

/** Throws if Resend refuses it. Without RESEND_API_KEY it only logs. */
export async function sendEmail({
  idempotencyKey,
  attachments,
  ...email
}: Email): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(`[email] RESEND_API_KEY is empty, skipped ${idempotencyKey}`);
    return;
  }
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM is not set");

  const { error } = await new Resend(apiKey).emails.send(
    {
      from,
      ...email,
      attachments: attachments?.map((file) => ({
        ...file,
        content: Buffer.from(file.content, "utf8"),
      })),
    },
    { idempotencyKey },
  );
  if (error) throw new Error(`Resend: ${error.message}`);
}
