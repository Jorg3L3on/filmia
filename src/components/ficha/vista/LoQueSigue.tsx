import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { toggleSigueWatchlist } from "@/app/actions/ficha-sigue";
import { PosterImage } from "@/components/PosterImage";
import SagaWhere from "@/components/ficha/saga/SagaWhere";
import { premiereDayLabel } from "@/lib/cine-alerts";
import { mxToday } from "@/lib/cine-core";
import { directorNext, nextSagaPart, notOutYet } from "@/lib/ficha-vista-sigue";
import { ownFilmsState } from "@/lib/ficha-vista-sigue-store";
import type { Saga } from "@/lib/saga";
import { getTmdbPersonFilmography, isTmdbConfigured } from "@/lib/tmdb";
import type { TmdbPerson } from "@/lib/tmdb-people";
import { previewFichaHref } from "@/lib/title-preview";
import { eyebrowClass, wellClass } from "@/lib/ui";
import LoQueSigueButton from "./LoQueSigueButton";

type Film = { tmdbId: number; name: string; originalName: string | null; year: number | null; posterPath: string | null };

type Props = {
  tmdbId: number | null;
  sagaPromise: Promise<Saga | null>;
  peoplePromise: Promise<TmdbPerson[]>;
  userIdPromise: Promise<string>;
};

/**
 * «Lo que sigue» (FIL-I95-5): the next film of the saga and the director's next
 * (announced with a date, else their latest you have not seen), each with where
 * to see it or its date, and Quiero ver, or Avísame when it is not out. A part
 * with no data is not drawn; with neither, the whole section is not.
 */
export default async function LoQueSigue({ tmdbId, sagaPromise, peoplePromise, userIdPromise }: Props) {
  const userId = await userIdPromise;
  const [saga, people] = await Promise.all([sagaPromise.catch(() => null), peoplePromise.catch(() => [])]);
  const director = people.find((person) => person.role === "director") ?? null;
  const filmography =
    director && isTmdbConfigured() ? await getTmdbPersonFilmography(director.id, "director").catch(() => null) : null;

  const seenIds = [
    ...(saga?.parts.map((part) => part.tmdbId) ?? []),
    ...(filmography ? [...filmography.upcoming, ...filmography.entries].map((entry) => entry.tmdbId) : []),
  ];
  const own = await ownFilmsState(userId, seenIds).catch(() => ({ watched: new Set<number>(), queued: new Set<number>() }));

  const part = nextSagaPart(saga, own.watched);
  const byDirector = directorNext(filmography, tmdbId, own.watched);
  if (!part && !byDirector) {
    return null;
  }
  const today = mxToday();
  return (
    <section
      id="lo-que-sigue"
      aria-labelledby="lo-que-sigue-h"
      className="space-y-3"
      data-ficha-lo-que-sigue
    >
      <h2 id="lo-que-sigue-h" className="font-serif text-lg text-paper">
        Lo que sigue
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {part ? (
          <NextCard
            lead={`La siguiente de ${saga?.name ?? "la saga"} · parte ${part.part}`}
            film={{ tmdbId: part.tmdbId, name: part.name, originalName: part.originalName, year: part.year, posterPath: part.posterPath }}
            date={part.releaseDate}
            today={today}
            userId={userId}
            queued={own.queued.has(part.tmdbId)}
          />
        ) : null}
        {byDirector && director ? (
          <NextCard
            lead={byDirector.upcoming ? `Lo próximo de ${director.name}` : `Más de ${director.name}`}
            film={{
              tmdbId: byDirector.entry.tmdbId,
              name: byDirector.entry.name,
              originalName: byDirector.entry.originalName ?? null,
              year: byDirector.entry.year ?? null,
              posterPath: byDirector.entry.posterPath ?? null,
            }}
            date={byDirector.entry.date}
            today={today}
            userId={userId}
            queued={own.queued.has(byDirector.entry.tmdbId)}
          />
        ) : null}
      </div>
    </section>
  );
}

const NextCard = ({
  lead,
  film,
  date,
  today,
  userId,
  queued,
}: {
  lead: string;
  film: Film;
  date: string | null;
  today: string;
  userId: string;
  queued: boolean;
}) => {
  const notOut = notOutYet(date, today);
  let when: ReactNode = null;
  if (notOut && date) {
    when = <span data-lo-que-sigue-date>Llega {premiereDayLabel(date, today)}</span>;
  } else {
    when = (
      <Suspense fallback={null}>
        <SagaWhere userId={userId} tmdbId={film.tmdbId} />
      </Suspense>
    );
  }
  return (
    <article className={`${wellClass} flex gap-3 p-3`} data-lo-que-sigue-card>
      <Link href={previewFichaHref("MOVIE", film.tmdbId)} className="w-20 shrink-0" aria-label={film.name}>
        <PosterImage name={film.name} posterPath={film.posterPath} className="rounded-lg" sizes="80px" tmdbSize="w185" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className={eyebrowClass}>{lead}</p>
        <p className="font-serif text-lg leading-tight text-paper text-balance">{film.name}</p>
        <p className="flex flex-wrap items-center gap-2 text-sm text-fog">
          {film.year ? <span>{film.year}</span> : null}
          {when}
        </p>
        <div className="mt-auto pt-1">
          <LoQueSigueButton film={film} initial={queued} notOut={notOut} action={toggleSigueWatchlist} />
        </div>
      </div>
    </article>
  );
};
