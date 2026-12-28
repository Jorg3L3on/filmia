import { Suspense } from "react";
import { loadCineActions } from "@/app/cine/cine-data";
import { BestOfYearSection } from "@/components/cine/BestOfYear";
import { CambioProvider } from "@/components/cine/Cambio";
import { Cartelera } from "@/components/cine/Cartelera";
import { CineActionsProvider } from "@/components/cine/CineActions";
import { CINE_UPDATE_HOUR_LABEL, StaleNotice } from "@/components/cine/CineParts";
import { CinePageSkeleton, CineSkeleton } from "@/components/cine/CineSkeleton";
import { CineIcon } from "@/components/cine/CineUi";
import { Esperas } from "@/components/cine/LasQueEsperas";
import { ProximosJueves } from "@/components/cine/ProximosJueves";
import { YaEnCasa } from "@/components/cine/YaEnCasa";
import { getCineLastRunAt, getHomeArrivals, getNowShowing, getUpcoming, getWatchlistCinema, type CineFilm } from "@/lib/cine";
import { addDays, formatLongDay, mxToday, pickCartelera, premiereWeeks, staleLabel, upcomingHorizon } from "@/lib/cine-core";
import { dressCineFilms } from "@/lib/cine-page";
import { parseTopYear } from "@/lib/cine-top";
import { getUserStreamingPlatforms } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cine",
} as const;

/** Six Thursdays, with room for a week without premieres. */
const UPCOMING_DAYS = 56;

type SearchParams = { anio?: string | string[] };

/**
 * Cine (FIL-100): the week's ticket, the premieres you wait for, the coming Thursdays, what
 * already reached home and the best of the year.
 */
export default function CinePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<CinePageSkeleton />}>
      <CineBody searchParams={searchParams} />
    </Suspense>
  );
}

const CineBody = async ({ searchParams }: { searchParams: Promise<SearchParams> }) => {
  const today = mxToday();
  const topYear = parseTopYear((await searchParams).anio, today);
  const [actions, platforms, now, upcoming, lastRunAt] = await Promise.all([
    loadCineActions(),
    getUserStreamingPlatforms(),
    getNowShowing(),
    getUpcoming(addDays(today, UPCOMING_DAYS)),
    getCineLastRunAt(),
  ]);
  const seen = new Set(actions.existing.filter((entry) => entry.kind === "MOVIE" && entry.watched).map((entry) => entry.tmdbId));
  const [arrivals, waiting] = await Promise.all([getHomeArrivals(platforms, Infinity), getWatchlistCinema(actions.userId)]);
  const home = arrivals.filter((film) => film.status !== "now" && !seen.has(film.tmdbId)).slice(0, 24);
  const cards = await dressCineFilms(actions.userId, [...now, ...upcoming, ...home, ...waiting]);
  const dress = (films: readonly CineFilm[]) => films.flatMap((film) => cards.get(film.catalogId) ?? []);

  const tickets = pickCartelera(dress(now), actions.existing);
  const weeks = premiereWeeks(dress(upcoming), today, actions.existing);
  const mine = new Set(home.filter((film) => film.onMine).map((film) => film.catalogId));
  const stale = staleLabel(lastRunAt);

  const header = (
    <header className="min-w-0">
      <h1 className="font-serif text-[34px] font-semibold leading-none tracking-[-0.02em] text-paper lg:text-[44px]">Cine</h1>
      <p className="mt-[5px] pr-14 text-sm text-[#dfe3e7] sm:pr-0 lg:mt-2 lg:text-[15px]">{formatLongDay(today)}</p>
      {stale ? (
        <div className="mt-1.5">
          <StaleNotice label={stale} />
        </div>
      ) : null}
    </header>
  );

  return (
    <CineActionsProvider
      existing={actions.existing}
      lists={actions.lists}
      memberships={actions.memberships}
      pinnedTitleId={actions.pinnedTitleId}
    >
      <div className="space-y-11 pb-6 lg:space-y-[76px]">
        {tickets.length > 0 ? (
          <Cartelera films={tickets} total={now.length} today={today} header={header} />
        ) : (
          <div data-cine="cartelera">
            {header}
            <div className="cine-boleto-vacio">
              <CineIcon name="ticket" className="size-11 text-[#e6e9ec]" />
              <h2 className="mt-4 text-balance font-serif text-[25px] font-semibold leading-[1.1] tracking-[-0.02em]">La cartelera llega en la mañana</h2>
              <p className="mt-2.5 text-pretty text-sm text-[#c4cad1]">Lo que está en los cines de México, cada día. {CINE_UPDATE_HOUR_LABEL}.</p>
            </div>
          </div>
        )}

        <Esperas films={dress(waiting)} today={today} invite={tickets.length === 0} />

        {weeks.length > 0 ? <ProximosJueves weeks={weeks} today={today} horizonYear={upcomingHorizon(today).slice(0, 4)} /> : null}

        <YaEnCasa films={dress(home).map((film) => ({ ...film, onMine: mine.has(film.catalogId) }))} mine={platforms} />

        <Suspense fallback={<CineSkeleton sections={1} header={false} label="Cargando lo mejor del año" />}>
          <CambioProvider value={String(topYear)}>
            <BestOfYearSection userId={actions.userId} year={topYear} />
          </CambioProvider>
        </Suspense>
      </div>
    </CineActionsProvider>
  );
};
