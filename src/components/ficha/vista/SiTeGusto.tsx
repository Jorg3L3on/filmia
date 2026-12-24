import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { SagaWhereChip } from "@/components/ficha/saga/SagaWhere";
import { pickSimilar } from "@/lib/ficha-vista-sigue";
import { ownFilmsState } from "@/lib/ficha-vista-sigue-store";
import { getSagaPartWhere, type SagaPartWhere } from "@/lib/saga/where";
import { getTmdbRelated, isTmdbConfigured } from "@/lib/tmdb";
import { previewFichaHref } from "@/lib/title-preview";
import { wellClass } from "@/lib/ui";

const CANDIDATES = 12;

/**
 * «Si te gustó» (FIL-I95-5): up to three films like this one that you can see on
 * your own platforms in Mexico, none you already watched. Taken from TMDB's
 * recommendations; with no TMDB, no match or no platform data, nothing is drawn.
 */
export default async function SiTeGusto({ tmdbId, userIdPromise }: { tmdbId: number | null; userIdPromise: Promise<string> }) {
  if (!tmdbId || !isTmdbConfigured()) {
    return null;
  }
  const related = await getTmdbRelated(tmdbId, "MOVIE", "recommendations").catch(() => []);
  const candidates = related.slice(0, CANDIDATES);
  if (candidates.length === 0) {
    return null;
  }
  const userId = await userIdPromise;
  const [own, wheres] = await Promise.all([
    ownFilmsState(userId, candidates.map((film) => film.tmdbId)).catch(() => ({ watched: new Set<number>(), queued: new Set<number>() })),
    Promise.all(candidates.map((film) => getSagaPartWhere(userId, film.tmdbId).catch(() => null))),
  ]);
  const whereOf = new Map<number, SagaPartWhere>();
  candidates.forEach((film, index) => {
    const where = wheres[index];
    if (where?.kind === "mine") {
      whereOf.set(film.tmdbId, where);
    }
  });
  const picks = pickSimilar(candidates, tmdbId, own.watched, new Set(whereOf.keys()));
  if (picks.length === 0) {
    return null;
  }
  return (
    <section id="si-te-gusto" aria-labelledby="si-te-gusto-h" className="space-y-3" data-ficha-si-te-gusto>
      <h2 id="si-te-gusto-h" className="font-serif text-lg text-paper">
        Si te gustó
      </h2>
      <ul className="grid grid-cols-3 gap-3">
        {picks.map((film) => {
          const where = whereOf.get(film.tmdbId);
          return (
            <li key={film.tmdbId} className={`${wellClass} space-y-2 p-2`} data-si-te-gusto-card>
              <Link href={previewFichaHref("MOVIE", film.tmdbId)} className="block" aria-label={film.name}>
                <PosterImage name={film.name} posterPath={film.posterPath} className="rounded-lg" sizes="(max-width: 768px) 30vw, 160px" tmdbSize="w342" />
              </Link>
              <p className="line-clamp-2 text-sm leading-tight text-paper">
                {film.name}
                {film.year ? <span className="text-fog"> · {film.year}</span> : null}
              </p>
              {where ? <SagaWhereChip where={where} /> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
