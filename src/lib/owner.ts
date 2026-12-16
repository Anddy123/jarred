// Owner-email gate for admin write actions. This is a deliberate SEAM for #2:
// once Supabase auth lands, the only thing that changes is HOW the current
// user's email is obtained (from the session) — the comparison stays here.
//
// Pure and side-effect-free so it unit-tests without env or a session.

export function isOwnerEmail(
  candidate: string | null | undefined,
  ownerEmail: string | null | undefined,
): boolean {
  if (!candidate || !ownerEmail) return false;
  return candidate.trim().toLowerCase() === ownerEmail.trim().toLowerCase();
}
