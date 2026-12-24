import Link from "next/link";
import { GhostPoster } from "@/components/cine/CineParts";
import { CineFilmLink, CineHeading, CineIcon, PosterWash } from "@/components/cine/CineUi";
import { ImdbAttribution } from "@/components/ImdbAttribution";
import { YearTopMore } from "@/components/cine/YearTopMore";
import { YearTopRow } from "@/components/cine/YearTopRow";
import { YourTopCard } from "@/components/cine/YourTopCard";
import { PosterImage } from "@/components/PosterImage";
import type { CineFilm } from "@/lib/cine";
import { mxToday } from "@/lib/cine-core";
import { IMDB_YEAR_TOP_SIZE, pendingTopDayLabel, topYearOptions } from "@/lib/cine-top";
import {
  getUserYearTop,
  getWatchedCatalogIds,
  getWatchedMoviesOfYear,
  getYearsWithTop,
  getYearTop,
  requestYearTop,
  type YearTopFilm,
} from "@/lib/cine-top-store";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";
import { CountUp } from "@/components/atmosphere/CountUp";

export const yearTopFilm = (film: YearTopFilm): CineFilm => ({
  catalogId: film.catalogId,
  tmdbId: film.tmdbId,
  name: film.name,
  originalName: film.originalName,
  year: film.year,
  posterPath: film.posterPath,
  mxReleaseDate: "",
  status: "gone",
  popularity: 0,
  streaming: [],
  directors: [],
});

/** What the block and the full page share: the IMDb hundred, what you saw of them, your own top. */
export const loadBestOfYear = async (userId: string, year: number) => {
  const today = mxToday();
  const top = await getYearTop(year);
  const currentYear = Number(today.slice(0, 4));
  const pending = top.length === 0 && year < currentYear - 1;
  if (pending) {
    requestYearTop(year);
  }
  const [watchedIds, yours, watched, yearsWithTop] = await Promise.all([
    getWatchedCatalogIds(userId, top.map((film) => film.catalogId)),
    getUserYearTop(userId, year),
    getWatchedMoviesOfYear(userId, year),
    pending ? getYearsWithTop() : Promise.resolve<number[]>([]),
  ]);
  return {
    today,
    top,
    watchedIds,
    yours,
    watched,
    pending,
    pendingDay: pending ? pendingTopDayLabel(year, yearsWithTop, today) : null,
    past: year < currentYear,
  };
};

type BestOfYearData = Awaited<ReturnType<typeof loadBestOfYear>>;

/** «Has visto 3 de 100», or the two ends in words. */
export const seenOfTopLabel = (seen: number, total: number) =>
  seen === 0 ? "No has visto ninguna de estas todavía" : seen >= total ? "Las viste todas" : null;

const SeenOfTop = ({ seen, total }: { seen: number; total: number }) => {
  const words = seenOfTopLabel(seen, total);
  return (
    <p className="text-sm text-fog">
      {words ?? (
        <>
          Has visto <CountUp value={seen} className="font-semibold text-paper" /> de {total}
        </>
      )}
    </p>
  );
};

/** Three rows the ranking will fill: the pending block keeps its height. */
const GhostRows = () => (
  <ol aria-hidden="true" className="space-y-1">
    {[1, 2, 3].map((rank) => (
      <li key={rank} className="flex items-center gap-3 py-1.5 pr-2">
        <span className="w-11 shrink-0 text-right font-serif text-[2.1rem] leading-none tabular-nums text-paper/15">{rank}</span>
        <GhostPoster className="w-11 shrink-0" />
        <span className="flex-1 space-y-2">
          <span className="block h-3 w-3/5 rounded-full bg-white/[0.06]" />
          <span className="block h-2.5 w-2/5 rounded-full bg-white/[0.04]" />
        </span>
      </li>
    ))}
  </ol>
);

/** The full page shows this many rows at a time. */
const YEAR_TOP_STEP = 25;

export const BestOfYearList = ({
  year,
  top,
  watchedIds,
  limit = IMDB_YEAR_TOP_SIZE,
  pending,
  pendingDay,
  attribution = true,
}: Pick<BestOfYearData, "top" | "watchedIds" | "pending" | "pendingDay"> & {
  year: number;
  limit?: number;
  /** false when the page puts IMDb's credit at its own foot (FIL-I44-16). */
  attribution?: boolean;
}) => {
  if (top.length === 0) {
    const previous = (
      <Link href={`/cine?anio=${year - 1}#mejor`} scroll={false} className={cn("font-medium text-cine", focusRing)}>
        mira {year - 1} <span aria-hidden="true">›</span>
      </Link>
    );
    return (
      <div className="space-y-3">
        <p className="rounded-2xl border border-white/8 bg-white/[0.02] p-4 text-sm text-fog">
          {pending ? (
            <>
              Todavía no tenemos el top de {year}. Lo calculamos {pendingDay}; mientras, {previous}
            </>
          ) : (
            <>Todavía es pronto para {year}. Mientras, {previous}</>
          )}
        </p>
        {pending ? <GhostRows /> : null}
      </div>
    );
  }
  const rows = top.slice(0, limit).map((film) => (
    <li key={film.catalogId}>
      <YearTopRow
        rank={film.rank}
        film={yearTopFilm(film)}
        imdbRating={film.imdbRating}
        imdbVotes={film.imdbVotes}
        watched={watchedIds.has(film.catalogId)}
      />
    </li>
  ));
  return (
    <>
      <ol id={`top-${year}`} className="space-y-1">
        {rows.length > YEAR_TOP_STEP ? <YearTopMore step={YEAR_TOP_STEP}>{rows}</YearTopMore> : rows}
      </ol>
      {attribution ? <ImdbAttribution /> : null}
    </>
  );
};

const Nota = ({ rating }: { rating: number }) => (
  <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums" aria-label={`${rating.toFixed(1)} en IMDb`}>
    <span aria-hidden="true" className="text-xs text-star">★</span>
    {rating.toFixed(1)}
  </span>
);

const Vista = ({ className }: { className?: string }) => (
  <span className={cn("inline-flex items-center gap-1 text-[13px] font-medium leading-[17px] text-success", className)}>
    <CineIcon name="check" className="size-[13px]" />
    Vista
  </span>
);

/** «‹ 2026 ›»: a year at a time, the ends switched off. */
const CambioDeAnio = ({ year, today }: { year: number; today: string }) => {
  const years = topYearOptions(today);
  const side = (target: number, icon: "left" | "right") =>
    years.includes(target) ? (
      <Link href={`/cine?anio=${target}#mejor`} scroll={false} aria-label={`Ver ${target}`} className={cn("grid size-11 place-items-center rounded-full", focusRing)}>
        <CineIcon name={icon} className="size-[17px]" />
      </Link>
    ) : (
      <span aria-hidden="true" className="grid size-11 place-items-center opacity-35">
        <CineIcon name={icon} className="size-[17px]" />
      </span>
    );
  return (
    <nav aria-label="Año" className="cine-anio">
      {side(year - 1, "left")}
      <span aria-current="page" className="text-sm font-semibold tabular-nums">{year}</span>
      {side(year + 1, "right")}
    </nav>
  );
};

/** Cine's last block (FIL-100): IMDb's first on a podium, the next four, and how many you have seen. */
export const BestOfYearSection = async ({ userId, year }: { userId: string; year: number }) => {
  const data = await loadBestOfYear(userId, year);
  const { top, watchedIds } = data;
  const seen = top.filter((film) => watchedIds.has(film.catalogId)).length;
  const first = top[0];
  const title = `Lo mejor de ${year}`;
  const yours = <YourTopCard variant="row" year={year} top={data.yours} watched={data.watched} past={data.past} topHref={null} />;

  if (!first) {
    return (
      <section id="mejor" aria-labelledby="mejor-h" className="scroll-mt-20 space-y-4" data-cine="mejor">
        <CineHeading id="mejor-h" title={title} aside="Según IMDb">
          <CambioDeAnio year={year} today={data.today} />
        </CineHeading>
        <BestOfYearList year={year} top={top} watchedIds={watchedIds} pending={data.pending} pendingDay={data.pendingDay} attribution={false} />
        {yours}
      </section>
    );
  }

  return (
    <section id="mejor" aria-labelledby="mejor-h" className="scroll-mt-20" data-cine="mejor">
      <div className="cine-podio">
        <PosterWash film={yearTopFilm(first)} className="is-podio" />
        <div className="relative flex min-w-0 flex-col justify-between gap-6">
          <div className="flex items-end">
            <span aria-hidden="true" className="cine-numero is-uno">1</span>
            <CineFilmLink film={yearTopFilm(first)} label={`${first.name}, número 1`} className="cine-poster z-[1] block h-[156px] w-[104px] lg:h-[222px] lg:w-[148px]">
              <PosterImage name="" posterPath={first.posterPath} ratio="fill" sizes="148px" />
            </CineFilmLink>
            <div className="min-w-0 pb-0.5 pl-3.5 lg:pl-5">
              <p className="cine-rotulo !text-accent-hover">Según IMDb</p>
              <h2 id="mejor-h" className="mt-[5px] font-serif text-[27px] font-semibold leading-[1.03] tracking-[-0.02em] lg:text-[34px]">{title}</h2>
              <p className="mb-1 mt-2 line-clamp-2 text-sm font-medium lg:mt-3 lg:text-[15px]">{first.name}</p>
              <span className="flex flex-wrap items-center gap-x-2.5">
                <Nota rating={first.imdbRating} />
                {watchedIds.has(first.catalogId) ? <Vista /> : null}
              </span>
            </div>
          </div>
          <div className="hidden lg:block">
            <Avance seen={seen} total={top.length} />
          </div>
        </div>
        <div className="relative flex min-w-0 flex-col justify-between gap-[18px]">
          <ol start={2} className="grid lg:grid-cols-4 lg:gap-3.5">
            {top.slice(1, 5).map((film) => (
              <li key={film.catalogId} className="min-w-0">
                <CineFilmLink film={yearTopFilm(film)} label={`${film.rank}. ${film.name}`} className="cine-puesto">
                  <span aria-hidden="true" className="cine-numero">{film.rank}</span>
                  <span className="cine-poster cine-puesto-arte">
                    <PosterImage name="" posterPath={film.posterPath} ratio="fill" sizes="140px" />
                  </span>
                  <span className="cine-puesto-texto">
                    <span className="min-w-0 lg:contents">
                      <span className="line-clamp-2 text-[15px] font-medium leading-[19px] lg:min-h-[38px] lg:w-full">{film.name}</span>
                      {watchedIds.has(film.catalogId) ? <Vista className="lg:order-1" /> : null}
                    </span>
                    <Nota rating={film.imdbRating} />
                  </span>
                </CineFilmLink>
              </li>
            ))}
          </ol>
          <div className="lg:hidden">
            <Avance seen={seen} total={top.length} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2.5 lg:justify-end">
            {yours}
            <Link href={`/cine/mejor/${year}`} className={cn("cine-vidrio is-chico press-scale flex-1 lg:flex-none", focusRing)}>
              Ver las {top.length}
            </Link>
            <CambioDeAnio year={year} today={data.today} />
          </div>
        </div>
      </div>
      <ImdbAttribution className="mt-3" />
    </section>
  );
};

/** «Has visto 17 de 100» with its bar. */
const Avance = ({ seen, total }: { seen: number; total: number }) => (
  <div>
    <SeenOfTop seen={seen} total={total} />
    <span aria-hidden="true" className="mt-2 block h-[5px] overflow-hidden rounded-[3px] bg-white/[0.14]">
      <span className="block h-full rounded-[3px] bg-accent" style={{ width: `${total > 0 ? (seen / total) * 100 : 0}%` }} />
    </span>
  </div>
);

export { SeenOfTop };
