import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { PosterImage } from "@/components/PosterImage";
import { PosterRail } from "@/components/PosterRail";
import { SharedPoster } from "@/components/SharedPoster";
import { cn } from "@/lib/cn";
import { previewPosterKey } from "@/lib/poster-flight";
import { SAGA_SECTION_ID, type Saga, type SagaPart } from "@/lib/saga";
import { sagaNextPart } from "@/lib/saga/look-core";
import { sagaBarSegments, sagaProgressLine, type SagaPartProgress, type SagaProgress } from "@/lib/saga/progress-core";
import { eyebrowClass, focusRing, posterFrame } from "@/lib/ui";
import SagaHeader from "./SagaHeader";
import SagaTeToca from "./SagaTeToca";
import SagaTimeline from "./SagaTimeline";

/**
 * «La saga» (FIL-I77-2): the saga's name, «Estás en la parte X de Y · Viste N»,
 * one bar segment per part (verde vista, naranja la actual) and the posters in
 * release order, anchored at `SAGA_SECTION_ID`. A tap on another part opens its
 * ficha with the shared-poster morph (the preview route redirects to your own
 * ficha when you have the film). `where` holds each part's streamed chip by
 * TMDB id. Slides at 375 px; five posters fit on desktop. The rail's stagger
 * and press scale already respect reduced motion.
 *
 * FIL-IDEA39 lays the new look over this: `SagaHeader`, `SagaTeToca` and
 * `SagaTimeline` fill in step by step, each replacing its piece of today's
 * markup. On desktop the body turns into two columns («Te toca» left, the
 * timeline right) only when «Te toca» renders, so an empty slot changes nothing.
 */
export type SagaShelfProps = {
  saga: Saga;
  progress: SagaProgress;
  where: Record<number, ReactNode>;
};

const segmentClass = {
  current: "bg-accent",
  watched: "bg-success",
  pending: "bg-line",
} as const;

export default function SagaShelf({ saga, progress, where }: SagaShelfProps) {
  const line = sagaProgressLine(saga, progress);
  const next = sagaNextPart(saga, progress);
  const nextWhere = next.kind === "next" ? where[next.part.tmdbId] : null;
  return (
    <section id={SAGA_SECTION_ID} aria-labelledby={`${SAGA_SECTION_ID}-title`} className="scroll-mt-24 space-y-3" data-saga-shelf>
      <SagaHeader saga={saga} progress={progress} />
      <div className="space-y-1">
        <h2 id={`${SAGA_SECTION_ID}-title`} className={eyebrowClass}>
          La saga
        </h2>
        <p className="font-serif text-lg text-paper">{saga.name}</p>
        <p className="text-sm text-fog">{line}</p>
      </div>

      <div
        data-saga-body
        className="lg:items-start lg:gap-6 lg:has-[[data-saga-te-toca]]:grid lg:has-[[data-saga-te-toca]]:grid-cols-[18rem_minmax(0,1fr)]"
      >
        <SagaTeToca saga={saga} next={next} where={nextWhere} />
        <div className="min-w-0 space-y-3">
          <SagaTimeline saga={saga} progress={progress} where={where} />
          <div className="flex gap-1" aria-hidden="true" data-saga-bar>
            {sagaBarSegments(saga, progress).map((segment) => (
              <span
                key={segment.tmdbId}
                data-state={segment.state}
                className={cn("h-1 flex-1 rounded-full", segmentClass[segment.state])}
              />
            ))}
          </div>

          <PosterRail ariaLabel={`${saga.name}: ${saga.parts.length} entregas en orden de estreno`} className="scroll-px-4">
            {saga.parts.map((part, index) => (
              <SagaPoster
                key={part.tmdbId}
                part={part}
                index={index}
                progress={progress.byTmdbId[part.tmdbId]}
                where={where[part.tmdbId]}
              />
            ))}
          </PosterRail>
        </div>
      </div>
    </section>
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

type SagaPosterProps = {
  part: SagaPart;
  index: number;
  progress: SagaPartProgress | undefined;
  where: ReactNode;
};

const posterWidth = "w-[116px] shrink-0 snap-start sm:w-[calc((100%-4rem)/5)]";

const SagaPoster = ({ part, index, progress, where }: SagaPosterProps) => {
  const poster = (
    <div className="relative">
      {/* The open film's own hero holds this morph name: only the other parts share it. */}
      <SharedPoster titleId={previewPosterKey("MOVIE", part.tmdbId)} share={!part.current}>
        <PosterImage name={part.name} posterPath={part.posterPath} sizes="(max-width: 640px) 116px, 180px" className={posterFrame} />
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
      <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-fog">
        {part.year ?? "Sin fecha"} · Parte {part.part}
      </p>
      <p className={cn("truncate font-serif text-sm", part.current ? "text-accent" : "text-paper")}>{part.name}</p>
      {where ? <div className="mt-1">{where}</div> : null}
    </>
  );

  const shared = {
    role: "listitem" as const,
    "aria-label": partLabel(part, progress),
    "data-saga-part": part.part,
    style: { "--stagger": index } as CSSProperties,
  };

  if (part.current) {
    return (
      <div {...shared} aria-current="true" className={cn("stagger-in", posterWidth)}>
        {poster}
        {caption}
      </div>
    );
  }

  return (
    <Link
      {...shared}
      href={`/titulos/tmdb/pelicula/${part.tmdbId}`}
      className={cn("card-physics press-scale stagger-in", posterWidth, focusRing)}
    >
      {poster}
      {caption}
    </Link>
  );
};
