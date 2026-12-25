import Link from "next/link";
import { PersonFaceCircle } from "@/components/ficha/PersonFace";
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
      <h2 id="ya-los-conocias-h" className="font-serif text-lg text-paper">
        Ya los conocías
      </h2>
      <ul className="space-y-3">
        {conocidos.map((person) => (
          <li key={person.id} className="flex items-start gap-3 rounded-2xl border border-paper/10 p-3">
            <Link
              href={buildPersonSearchHref({ personId: person.id, role: SEARCH_ROLE[person.role], name: person.name })}
              className="flex w-16 shrink-0 flex-col items-center gap-1 text-center"
            >
              <PersonFaceCircle
                name={person.name}
                profilePath={person.profilePath}
                className="size-14"
                sizes="56px"
                initialsClassName="text-base"
              />
            </Link>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium text-paper">
                {person.name} <span className="font-normal text-fog">· {ROLE_LABEL[person.role]}</span>
              </p>
              <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-fog">
                {person.films.map((film) => (
                  <li key={film.catalogId}>
                    <Link href={previewFichaHref("MOVIE", film.tmdbId)} className="hover:text-paper">
                      {film.name}
                    </Link>
                    {film.rating != null ? <span className="text-accent"> · {film.rating}/10</span> : null}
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
