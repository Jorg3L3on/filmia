import Link from "next/link";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { StarScore } from "@/components/ficha/StarScore";
import { PersonFaceCircle } from "@/components/ficha/PersonFace";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";
import { conocidosDe, ROLE_LABEL } from "@/lib/people/conocidos";
import { loadConocidosFilms } from "@/lib/people/conocidos-store";
import { buildPersonSearchHref, type PersonRole } from "@/lib/person-filmography";
import { previewFichaHref } from "@/lib/title-preview";
import type { TmdbPerson, TmdbPersonRole } from "@/lib/tmdb-people";

const SEARCH_ROLE: Record<TmdbPersonRole, PersonRole> = {
  director: "director",
  creator: "director",
  cast: "reparto",
  dp: "fotografia",
  composer: "reparto",
};

/** «Ya los conocías» (FIL-I95-3): who of this film was already in your diary. Hidden when nobody was. */
export const YaLosConocias = async ({
  catalogId,
  peoplePromise,
  userIdPromise,
}: {
  catalogId: string;
  peoplePromise: Promise<TmdbPerson[]>;
  userIdPromise: Promise<string>;
}) => {
  const [people, userId] = await Promise.all([peoplePromise, userIdPromise]);
  const conocidos = conocidosDe(catalogId, people, await loadConocidosFilms(userId, people.map((person) => person.id)));
  if (conocidos.length === 0) {
    return null;
  }
  return (
    <section id="ya-los-conocias" data-ficha-conocidos aria-labelledby="ya-los-conocias-h" className="space-y-3">
      <h2 id="ya-los-conocias-h" className={sectionTitleClass}>
        Ya los conocías
      </h2>
      <ul className="ficha-panel space-y-4">
        {conocidos.map((person) => (
          <li key={person.id} className="flex items-start gap-3">
            <Link
              href={buildPersonSearchHref({ personId: person.id, role: SEARCH_ROLE[person.role], name: person.name })}
              aria-label={`Ver más de ${person.name}`}
              className={cn("shrink-0 rounded-full", focusRing)}
            >
              <PersonFaceCircle
                name={person.name}
                profilePath={person.profilePath}
                className="size-14"
                sizes="56px"
                initialsClassName="text-base"
              />
            </Link>
            <div className="min-w-0">
              <p className="text-sm font-medium text-paper">
                {person.name} <span className="font-normal text-fog">· {ROLE_LABEL[person.role]}</span>
              </p>
              <ul className="flex flex-wrap gap-x-4 text-sm text-fog">
                {person.films.map((film) => (
                  <li key={film.catalogId} className="flex max-w-full items-center gap-1.5">
                    <Link href={previewFichaHref("MOVIE", film.tmdbId)} className={cn("inline-flex min-h-11 min-w-11 items-center underline decoration-white/30 underline-offset-4 hover:text-paper", focusRing)}>
                      {film.name}
                    </Link>
                    {film.rating != null ? <StarScore rating={film.rating} className="text-paper" /> : null}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
