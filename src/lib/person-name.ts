const words = (name: string | null) =>
  (name ?? "").trim().split(/\s+/).filter(Boolean);

export function firstName(name: string | null): string | null {
  return words(name)[0] ?? null;
}

/** "JS" for Jordan Smith; the email's first letter when there is no name. */
export function initials(name: string | null, email: string): string {
  const all = words(name);
  const picked = all.length > 1 ? [all[0], all[all.length - 1]] : all;
  const letters = picked.length > 0 ? picked : [email];
  return letters
    .map((word) => [...word][0] ?? "")
    .join("")
    .toUpperCase();
}
