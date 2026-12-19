// The coach's (owner's) email is config, not a table. This is the one place
// that reads it, so every check and every coach email agrees on the value.
// No `server-only`: the proxy reads it too.

/** The configured owner email, trimmed and lowercased, or null when unset. */
export function ownerEmail(): string | null {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  return email ? email : null;
}

/** The owner email; throws when it isn't configured. */
export function requireOwnerEmail(): string {
  const email = ownerEmail();
  if (!email) throw new Error("OWNER_EMAIL is not set");
  return email;
}
