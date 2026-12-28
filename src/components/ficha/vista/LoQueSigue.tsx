import Link from "next/link";
import { Suspense } from "react";
import { toggleSigueWatchlist } from "@/app/actions/ficha-sigue";
import { PosterImage } from "@/components/PosterImage";
import SagaWhere from "@/components/ficha/saga/SagaWhere";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { premiereDayLabel } from "@/lib/cine-alerts";
import { mxToday } from "@/lib/cine-core";
import { cn } from "@/lib/cn";
import { notOutYet } from "@/lib/ficha-vista-sigue";
import type { SiguePick } from "@/lib/ficha-vista-sigue-store";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";
import LoQueSigueButton from "./LoQueSigueButton";

/**
 * «Lo que sigue» (FIL-I95-5): the director's next film (announced with a date, else their latest you
 * have not seen), where to see it or its date, and Quiero ver, or Avísame when it is not out. The
 * saga's next part lives in «Te toca», so no film shows twice (FIL-145). With no film, no section.
 */
export default async function LoQueSigue({
  siguePromise,
  userIdPromise,
}: {
  siguePromise: Promise<SiguePick | null>;
  userIdPromise: Promise<string>;
}) {
  const [sigue, userId] = await Promise.all([siguePromise, userIdPromise]);
  if (!sigue) {
    return null;
  }
  const { entry, director, upcoming, queued } = sigue;
  const film = {
    tmdbId: entry.tmdbId,
    name: entry.name,
    originalName: entry.originalName ?? null,
    year: entry.year ?? null,
    posterPath: entry.posterPath ?? null,
  };
  const today = mxToday();
  const notOut = notOutYet(entry.date, today);
  return (
    <section id="lo-que-sigue" aria-labelledby="lo-que-sigue-h" className="space-y-3" data-ficha-lo-que-sigue>
      <h2 id="lo-que-sigue-h" className={sectionTitleClass}>
        Lo que sigue
      </h2>
      <article className="ficha-panel flex flex-wrap gap-4" data-lo-que-sigue-card>
        <Link
          href={previewFichaHref("MOVIE", film.tmdbId)}
          className={cn("w-24 shrink-0 self-start rounded-lg", focusRing)}
          aria-label={film.name}
        >
          <PosterImage name={film.name} posterPath={film.posterPath} className="rounded-lg" sizes="96px" tmdbSize="w185" />
        </Link>
        <div className="flex min-w-0 flex-[1_1_8rem] flex-col gap-1.5">
          <p className="text-sm text-fog">{upcoming ? `Lo próximo de ${director}` : `Más de ${director}`}</p>
          <p className="font-serif text-lg leading-tight text-paper text-balance">{film.name}</p>
          <p className="flex flex-wrap items-center gap-2 text-sm text-fog">
            {film.year ? <span>{film.year}</span> : null}
            {notOut && entry.date ? (
              <span data-lo-que-sigue-date>Llega {premiereDayLabel(entry.date, today)}</span>
            ) : (
              <Suspense fallback={null}>
                <SagaWhere userId={userId} tmdbId={film.tmdbId} />
              </Suspense>
            )}
          </p>
          <div className="mt-auto pt-1">
            <LoQueSigueButton film={film} initial={queued} notOut={notOut} action={toggleSigueWatchlist} />
          </div>
        </div>
      </article>
    </section>
  );
}
