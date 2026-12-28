"use client";

import { MatchText } from "@/components/tmdb-search/SearchPosterTile";
import { captionClass, rowTitleClass, subcaptionClass } from "@/components/tmdb-search/estilos";
import { TmdbPersonAvatar } from "@/components/TmdbPersonAvatar";
import { cn } from "@/lib/cn";
import { departmentLabel, isObscurePerson, type PersonHit } from "@/lib/person-filmography";
import { markMatch } from "@/lib/search-match";
import { focusRing } from "@/lib/ui";

/** How many faces the row shows: the known ones first, as the «Persona» chip orders them. */
const PEOPLE_ROW_LIMIT = 8;

/**
 * «Personas» under the titles of «Todos» (FIL-I98): the people whose name matches what was typed,
 * as a row of round faces. A tap opens the person, in the role they are known for.
 */
export const SearchPeopleRow = ({
  people,
  query,
  onOpen,
}: {
  people: PersonHit[];
  query: string;
  onOpen: (person: PersonHit) => void;
}) => {
  const shown = people.filter((person) => !isObscurePerson(person)).slice(0, PEOPLE_ROW_LIMIT);
  if (shown.length === 0) {
    return null;
  }
  return (
    <section className="space-y-3" aria-labelledby="buscar-personas" data-search-people>
      <h2 id="buscar-personas" className={rowTitleClass}>
        Personas
      </h2>
      <ul className="rail rail-fade -mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {shown.map((person, index) => (
          <li key={person.id} className="buscar-entra w-[6.25rem] shrink-0" style={{ "--stagger": index } as React.CSSProperties}>
            <button
              type="button"
              onClick={() => onOpen(person)}
              data-search-person={person.id}
              className={cn("press-scale flex w-full flex-col items-center gap-2 rounded-2xl px-1 py-1.5 text-center", focusRing)}
            >
              <TmdbPersonAvatar personId={person.id} name={person.name} profilePath={person.profilePath} size={64} />
              <span className={captionClass}>
                <MatchText parts={markMatch(person.name, query)} />
              </span>
              <span className={cn(subcaptionClass, "max-w-full")}>{departmentLabel(person.department) ?? "Persona"}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
