"use client";

import Link from "next/link";
import { useRef, type PointerEvent, type ReactNode } from "react";
import { useCineActions } from "@/components/cine/CineActions";
import { PosterImage } from "@/components/PosterImage";
import { TeAvisamos } from "@/components/cine/TeAvisamos";
import { BellButton, CineIcon } from "@/components/cine/CineUi";
import { TmdbPersonAvatar } from "@/components/TmdbPersonAvatar";
import type { CineFilm } from "@/lib/cine";
import { directedByLabel, shortDirectorName } from "@/lib/cine-directors";
import { cn } from "@/lib/cn";
import { menuVia } from "@/components/tmdb-search/SearchRowMenu";
import { useLongPress } from "@/lib/motion";
import { focusRing, posterFrame } from "@/lib/ui";

type CinePosterProps = {
  film: CineFilm;
  /** Over the poster, top-left: «Estreno», a platform logo… */
  badge?: ReactNode;
  /** Under the title: «6 nov», «Netflix»… */
  caption?: ReactNode;
  className?: string;
  sizes?: string;
  priority?: boolean;
  /** Próximamente: the bell of «Próximos jueves» over the poster; it also takes the film out. */
  bell?: boolean;
  /** Under the tile, outside its link: the countdown on Próximamente (FIL-I46-4). */
  after?: ReactNode;
};

/** A Cine poster: tap → ficha, hold (or right click) → the Buscar menu anchored on it. */
export const CinePoster = ({
  film,
  badge,
  caption,
  className,
  sizes = "(max-width: 640px) 34vw, 180px",
  priority,
  bell = false,
  after,
}: CinePosterProps) => {
  const { hrefFor, statusOf, openMenu } = useCineActions();
  const frameRef = useRef<HTMLDivElement>(null);
  const firedRef = useRef(false);
  const status = statusOf(film);

  const open = (pointerType: string) => {
    const node = frameRef.current;
    if (!node) {
      return;
    }
    firedRef.current = true;
    navigator.vibrate?.(8);
    openMenu(film, node.getBoundingClientRect(), menuVia(pointerType));
  };
  const longPress = useLongPress(open);

  return (
    <article className={cn("relative min-w-0", className)}>
      <Link
        href={hrefFor(film)}
        prefetch={false}
        aria-label={`${film.name}${film.year ? ` (${film.year})` : ""}${directedByLabel(film.directors)}${status === "watched" ? ", vista" : status === "watchlist" ? ", en Quiero ver" : ""}`}
        className={cn("group block select-none [-webkit-touch-callout:none]", focusRing)}
        onClickCapture={(event) => {
          if (firedRef.current) {
            firedRef.current = false;
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          open("mouse");
          firedRef.current = false;
        }}
        {...longPress}
        onPointerDown={(event: PointerEvent) => {
          firedRef.current = false;
          longPress.onPointerDown(event);
        }}
      >
        <div ref={frameRef} className={cn(posterFrame, "card-physics press-scale relative")}>
          <PosterImage name={film.name} posterPath={film.posterPath} sizes={sizes} priority={priority} />
          {badge ? <div className="absolute left-1.5 top-1.5 flex items-center gap-1">{badge}</div> : null}
          {status && !(bell && status === "watchlist") ? (
            <span className="cine-etiqueta absolute bottom-1.5 left-1.5">
              <CineIcon name="check" className="size-3.5" />
              {status === "watched" ? "Vista" : "Quiero ver"}
            </span>
          ) : null}
        </div>
        <p className="mt-2.5 font-serif text-base font-semibold leading-[1.188] tracking-[-0.02em] text-paper [overflow-wrap:anywhere]">
          {film.name}
        </p>
        <DirectorCredit directors={film.directors} />
        {caption ? <p className="mt-1 text-sm leading-[1.286] text-[#c4cad1]">{caption}</p> : null}
      </Link>
      {bell ? <BellButton film={film} /> : null}
      {after}
    </article>
  );
};

/** «De D. Villeneuve», as on Cine's own cards; nothing at all when the director is unknown. */
const DirectorCredit = ({ directors }: { directors: CineFilm["directors"] }) => {
  const first = directors[0];
  if (!first) {
    return null;
  }
  const more = directors.length - 1;
  return (
    <div aria-hidden="true" className="mt-1.5 flex min-w-0 items-center gap-1.5 text-sm leading-[1.286] text-[#c4cad1]">
      <TmdbPersonAvatar personId={first.id} name={first.name} profilePath={first.profilePath} size={24} className="cine-aro" />
      <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">
        De {shortDirectorName(first.name)}
        {more > 0 ? <span className="whitespace-nowrap"> +{more}</span> : null}
      </span>
    </div>
  );
};

/** «Hoy» on the premiere day, «Estreno» for the three days after (premiereTag). */
export const PremiereTag = ({ label = "Estreno" }: { label?: "Hoy" | "Estreno" }) => <span className="cine-etiqueta">{label}</span>;

/** Próximamente (FIL-I46-4): «En 12 días» and, with the film in Quiero ver, whether this device will warn you. */
export const PremiereCountdown = ({ film, label }: { film: CineFilm; label: string | null }) => {
  const saved = useCineActions().statusOf(film) === "watchlist";
  return (
    <div className="mt-1 flex flex-col items-start">
      {label ? (
        <span data-countdown className="cine-countdown">
          {label}
        </span>
      ) : null}
      {/* The space is always there: saving a film must not push the weeks below (FIL-151). */}
      <div className="mt-0.5 min-h-11">{saved ? <TeAvisamos film={film} link /> : null}</div>
    </div>
  );
};
