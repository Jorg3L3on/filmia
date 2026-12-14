import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { PosterImage } from "@/components/PosterImage";
import { SharedPoster } from "@/components/SharedPoster";
import { cn } from "@/lib/cn";
import { previewPosterKey } from "@/lib/poster-flight";
import type { Saga, SagaPart } from "@/lib/saga";
import { sagaCleanName } from "@/lib/saga/look-core";
import {
  sagaDecadeJumps,
  sagaTimelineKnots,
  type SagaKnot,
  type SagaPartProgress,
  type SagaProgress,
} from "@/lib/saga/progress-core";
import { focusRing, posterFrame } from "@/lib/ui";
import SagaTimelineRail from "./SagaTimelineRail";

/**
 * The parts on a timeline (FIL-IDEA39, step 4): one knot per year (green
 * watched and the stretch between two watched parts, orange ring yours,
 * hollow pending), 150 px posters (180 px on desktop), whole titles on two
 * lines and where to see each part as its platform's logo (`SagaWhereChip`).
 * The rail opens centred on your part and, past eight parts, carries decade
 * jumps (`SagaTimelineRail`). A tap on another part opens its ficha with the
 * shared-poster flight; the cascade and press scale respect reduced motion.
 */
export type SagaTimelineProps = {
  saga: Saga;
  progress: SagaProgress;
  where: Record<number, ReactNode>;
};

export default function SagaTimeline({ saga, progress, where }: SagaTimelineProps) {
  const knots = sagaTimelineKnots(saga, progress);
  const currentIndex = Math.max(0, saga.parts.findIndex((part) => part.current));
  return (
    <div data-saga-timeline>
      <SagaTimelineRail
        ariaLabel={`${sagaCleanName(saga)}: ${saga.parts.length} entregas en orden de estreno`}
        currentIndex={currentIndex}
        jumps={sagaDecadeJumps(saga)}
      >
        {saga.parts.map((part, index) => (
          <SagaTimelinePart
            key={part.tmdbId}
            part={part}
            stagger={Math.min(Math.abs(index - currentIndex), MAX_STAGGER)}
            knot={knots[index]}
            last={index === saga.parts.length - 1}
            progress={progress.byTmdbId[part.tmdbId]}
            where={where[part.tmdbId]}
          />
        ))}
      </SagaTimelineRail>
    </div>
  );
}

const partLabel = (part: SagaPart, progress: SagaPartProgress | undefined) =>
  [
    part.name,
    part.year ? `${part.year}` : null,
    `parte ${part.part}`,
    part.current ? "estás aquí" : null,
    progress?.watched ? "la viste" : null,
    progress?.inWatchlist ? "en Quiero ver" : null,
  ]
    .filter(Boolean)
    .join(", ");

/** The year over the knot, the knot, and the stretch of line to the next part. */
const Knot = ({ part, knot, last }: { part: SagaPart; knot: SagaKnot; last: boolean }) => (
  <div className="mb-2.5" aria-hidden="true">
    <p
      className={cn(
        "mb-1.5 text-xs font-semibold tabular-nums tracking-wide",
        knot.state === "current" ? "text-accent" : knot.watched ? "text-paper" : "text-fog",
      )}
    >
      {part.year ?? "Sin fecha"}
    </p>
    <div className="relative flex h-4 items-center">
      {last ? null : (
        <span
          className={cn(
            "absolute left-2 top-1/2 h-0.5 w-[calc(100%+1rem)] -translate-y-1/2 rounded-full",
            knot.watchedToNext ? "bg-success" : "bg-line",
          )}
          data-saga-stretch={knot.watchedToNext ? "watched" : "pending"}
        />
      )}
      <span
        className={cn(
          "relative z-10 block rounded-full",
          knot.state === "current"
            ? cn("size-4 ring-[3px] ring-accent ring-offset-2 ring-offset-canvas", knot.watched ? "bg-success" : "bg-canvas")
            : knot.watched
              ? "size-3.5 bg-success"
              : "size-3.5 border-2 border-fog/60 bg-canvas",
        )}
        data-saga-knot={knot.state}
      />
    </div>
  </div>
);

/**
 * The cascade starts at your part, where the rail opens, and spreads out from
 * it; capped so a long saga's far parts never wait.
 */
const MAX_STAGGER = 5;

type SagaTimelinePartProps = {
  part: SagaPart;
  stagger: number;
  knot: SagaKnot;
  last: boolean;
  progress: SagaPartProgress | undefined;
  where: ReactNode;
};

const partWidth = "w-[150px] shrink-0 snap-start lg:w-[180px]";

const SagaTimelinePart = ({ part, stagger, knot, last, progress, where }: SagaTimelinePartProps) => {
  const poster = (
    <div className="relative">
      {/* The open film's own hero holds this morph name: only the other parts share it. */}
      <SharedPoster titleId={previewPosterKey("MOVIE", part.tmdbId)} share={!part.current}>
        <PosterImage name={part.name} posterPath={part.posterPath} sizes="(max-width: 1024px) 150px, 180px" className={posterFrame} />
      </SharedPoster>
      {progress?.watched ? (
        <span
          className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-success text-canvas shadow"
          data-saga-watched
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} className="size-3.5">
            <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      ) : progress?.inWatchlist ? (
        <span
          className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-canvas/85 text-accent shadow"
          data-saga-watchlist
          aria-hidden="true"
          title="En Quiero ver"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="size-3.5">
            <path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1z" />
          </svg>
        </span>
      ) : null}
      {part.current ? <span className="pointer-events-none absolute inset-0 rounded-poster ring-2 ring-inset ring-accent" aria-hidden="true" /> : null}
      {part.current ? (
        <span className="absolute inset-x-0 bottom-2 mx-auto w-fit rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-ink shadow">
          Estás aquí
        </span>
      ) : null}
    </div>
  );

  const caption = (
    <>
      <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-fog">Parte {part.part}</p>
      <p
        className={cn("line-clamp-2 font-serif text-[15px] leading-snug text-balance", part.current ? "text-accent" : "text-paper")}
        data-saga-title
      >
        {part.name}
      </p>
      {where ? <div className="mt-1.5">{where}</div> : null}
    </>
  );

  const shared = {
    role: "listitem" as const,
    "aria-label": partLabel(part, progress),
    "data-saga-part": part.part,
    style: { "--stagger": stagger } as CSSProperties,
  };

  const body = (
    <>
      <Knot part={part} knot={knot} last={last} />
      {poster}
      {caption}
    </>
  );

  if (part.current) {
    return (
      <div {...shared} aria-current="true" className={cn("stagger-in", partWidth)}>
        {body}
      </div>
    );
  }

  return (
    <Link
      {...shared}
      href={`/titulos/tmdb/pelicula/${part.tmdbId}`}
      className={cn("card-physics press-scale stagger-in", partWidth, focusRing)}
    >
      {body}
    </Link>
  );
};
