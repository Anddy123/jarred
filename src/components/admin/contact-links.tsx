const linkClass =
  "press block w-fit py-[6px] wrap-anywhere text-text-2 underline decoration-line-strong underline-offset-4 fine-hover:text-text";

export function ContactLinks({
  email,
  phone,
}: {
  email: string;
  phone: string | null;
}) {
  return (
    <>
      <a href={`mailto:${email}`} className={linkClass}>
        {email}
      </a>
      {phone && (
        <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={linkClass}>
          {phone}
        </a>
      )}
    </>
  );
}
