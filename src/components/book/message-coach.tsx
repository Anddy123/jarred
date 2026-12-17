import type { ReactNode } from "react";

/** The way forward when there is nothing to book: the coach's Instagram. */
export function MessageCoach({
  instagram,
  children,
}: {
  instagram: string;
  children: ReactNode;
}) {
  const handle = instagram.replace(/^@/, "");
  return (
    <a
      href={`https://www.instagram.com/${encodeURIComponent(handle)}`}
      target="_blank"
      rel="noreferrer"
      className="press inline-block rounded-[2px] border border-line-strong px-[24px] py-[16px] font-semibold"
    >
      Message @{handle} {children}
    </a>
  );
}
