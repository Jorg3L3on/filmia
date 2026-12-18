import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { staggerStyle } from "@/lib/motion-style";
import { buildPersonSearchHref } from "@/lib/person-filmography";
import { personInitials, type PeopleRailItem } from "@/lib/tmdb-people";
import { focusRing } from "@/lib/ui";

/** w342 keeps a 100 px face sharp on a 3x screen (w185 blurred, FIL-I79-1). */
const profileUrl = (path: string) => `https://image.tmdb.org/t/p/w342${path}`;

/**
 * «Reparto y equipo» in the Apple TV style (FIL-I79-1): Dirección · Fotografía ·
 * up to fourteen cast as large round faces with no card, the name under each and
 * the character (or the crew job, in accent) under it. A face without a TMDB photo
 * gets its initials in a circle of the same size, so the row never breaks. Each
 * face opens the person's filmography in that role (`/buscar?persona=…&rol=…`).
 */
export const PeopleRail = ({ items }: { items: readonly PeopleRailItem[] }) => {
  if (items.length === 0) {
    return null;
  }

  return (
    <section className="relative space-y-3.5" aria-label="Reparto y equipo">
      <h2 className="text-lg font-semibold tracking-tight text-paper sm:text-xl">Reparto y equipo</h2>
      <ul className="rail rail-fade -mx-4 flex gap-4 overflow-x-auto px-4 pb-1.5 sm:mx-0 sm:gap-6 sm:px-0">
        {items.map((person, index) => (
          <li key={`${person.role}-${person.id}`} className="stagger-in shrink-0" style={staggerStyle(index)}>
            <Link
              href={buildPersonSearchHref({ personId: person.id, role: person.role, name: person.name })}
              aria-label={person.detail ? `${person.name}, ${person.detail}` : person.name}
              className={cn(
                "person-face press-scale group flex w-[5.25rem] flex-col items-center gap-2 rounded-2xl pt-1 text-center sm:w-[7rem]",
                focusRing,
              )}
            >
              <span className="person-face-circle relative block size-[4.75rem] shrink-0 overflow-hidden rounded-full sm:size-[6.25rem]">
                {person.profilePath ? (
                  <Image
                    src={profileUrl(person.profilePath)}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 76px, 100px"
                    unoptimized
                    className="person-photo object-cover"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="person-initials flex size-full items-center justify-center text-xl font-semibold tracking-wide text-paper sm:text-2xl"
                  >
                    {personInitials(person.name)}
                  </span>
                )}
              </span>
              <span className="line-clamp-2 text-[13px] font-medium leading-tight text-paper sm:text-sm">
                {person.name}
              </span>
              {person.detail ? (
                <span
                  className={cn(
                    "-mt-1.5 line-clamp-2 text-[11px] leading-snug sm:text-xs",
                    person.crew ? "text-accent" : "text-fog",
                  )}
                >
                  {person.detail}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};
