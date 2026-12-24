import { CinePoster, PremiereCountdown } from "@/components/cine/CinePoster";
import { GhostPoster, TicketStub, weekCountLabel } from "@/components/cine/CineParts";
import { FadeRail } from "@/components/cine/FadeRail";
import type { CineFilm } from "@/lib/cine";
import { countdownLabel, formatShortDay, groupByWeek, leadDay, monthHeading, watchlistFirst } from "@/lib/cine-core";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";

export const weekAnchor = (week: string) => `semana-${week}`;

/**
 * Próximamente: one row per week, a ticket stub with its day and the month as a heading.
 * Within a week, films on your Quiero ver (`watchlist`, FIL-30) come first.
 */
export const UpcomingTimeline = ({
  films,
  watchlist = [],
  today,
}: {
  films: CineFilm[];
  /** Mexico City's day: the countdown on each tile (FIL-I46-4). */
  today?: string;
  watchlist?: Parameters<typeof watchlistFirst>[1];
}) => {
  if (films.length === 0) {
    return (
      <div className="flex items-center gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-4">
        <GhostPoster className="w-14 shrink-0" />
        <p className="text-sm text-fog">Aún no hay estrenos anunciados.</p>
      </div>
    );
  }

  const weeks = groupByWeek(films);
  return (
    <ol className="space-y-5">
      {weeks.map((week, index) => {
        const lead = leadDay(week.items);
        // By year and month: with a horizon over a year long, two Decembers can be neighbors (FIL-94).
        const monthOf = (group: (typeof weeks)[number]) => (group.items[0]?.mxReleaseDate ?? group.week).slice(0, 7);
        const previous = weeks[index - 1];
        const newMonth = !previous || monthOf(previous) !== monthOf(week);
        return (
          <li key={week.week} id={weekAnchor(week.week)} className="scroll-mt-24 space-y-3">
            {newMonth ? (
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cine">{monthHeading(week.items[0]?.mxReleaseDate ?? week.week, today)}</h3>
            ) : null}
            <div className="flex gap-3">
              <div className="flex shrink-0 flex-col items-center gap-2 pt-1">
                <TicketStub day={lead} />
                <span className="text-[10px] tabular-nums text-mist">{weekCountLabel(week.items.length)}</span>
                <span aria-hidden="true" className="w-px flex-1 bg-gradient-to-b from-white/15 to-transparent" />
              </div>
              <FadeRail
                label={`Semana del ${formatShortDay(week.week)}`}
                className="-mr-4 flex min-w-0 flex-1 snap-x gap-3 overflow-x-auto overscroll-x-contain pb-1 pr-4 touch-pan-x"
              >
                {watchlistFirst(week.items, watchlist).map((film, itemIndex) => (
                  <div key={film.catalogId} role="listitem" className="w-[26vw] max-w-[8.5rem] shrink-0 snap-start sm:w-[8.5rem]">
                    <CinePoster
                      film={film}
                      priority={index === 0 && itemIndex < 3}
                      sizes="(max-width: 640px) 28vw, 140px"
                      compact
                      caption={film.mxReleaseDate === lead ? undefined : formatShortDay(film.mxReleaseDate)}
                      after={today ? <PremiereCountdown key="countdown" film={film} label={countdownLabel(film.mxReleaseDate, today)} /> : null}
                    />
                  </div>
                ))}
              </FadeRail>
            </div>
          </li>
        );
      })}
    </ol>
  );
};

/** «Netflix», or «Netflix +1» from two platforms (the full list is on the ficha). */
export const streamingCaption = (streaming: readonly CineFilm["streaming"][number][]) => {
  const first = streaming[0];
  if (!first) {
    return undefined;
  }
  return streaming.length > 1 ? `${PLATFORM_SERVICE_LABEL[first]} +${streaming.length - 1}` : PLATFORM_SERVICE_LABEL[first];
};
