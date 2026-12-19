import { Badge } from "@/components/ui/badge";
import { PictureSlot } from "@/components/ui/picture-slot";
import { SectionHeading } from "@/components/ui/section-heading";
import type { SiteContent } from "@/data/types";

export function CoachSection({
  coach,
  location,
}: {
  coach: SiteContent["coach"];
  location: string;
}) {
  return (
    <section className="site-wrap flex flex-wrap items-center gap-[56px] pt-[128px]">
      <PictureSlot
        src={coach.photoUrl}
        alt={coach.name}
        placeholder="Coach portrait"
        sizes="(min-width: 1000px) 570px, 100vw"
        className="aspect-square flex-[1_1_380px] max-sm:flex-[1_1_100%]"
      />
      <div className="min-w-0 flex-[1_1_480px]">
        <SectionHeading kicker="Meet your coach">{coach.name}</SectionHeading>
        <p className="mt-[24px] text-[18px] leading-[1.65] text-text-2">
          {coach.bio}
        </p>
        <ul className="mt-[32px] flex flex-wrap gap-[8px]">
          {[...coach.credentials, location].map((credential) => (
            <li key={credential} className="flex">
              <Badge variant="outline">{credential}</Badge>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
