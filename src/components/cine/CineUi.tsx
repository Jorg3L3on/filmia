"use client";

import Link from "next/link";
import { useRef, type PointerEvent, type ReactNode } from "react";
import { useCineActions } from "@/components/cine/CineActions";
import { PosterImage } from "@/components/PosterImage";
import { TmdbPersonAvatar, type TmdbPersonAvatarSize } from "@/components/TmdbPersonAvatar";
import { menuVia } from "@/components/tmdb-search/SearchRowMenu";
import type { CineFilm } from "@/lib/cine";
import { faceLabel, type CineFace } from "@/lib/cine-people";
import { cn } from "@/lib/cn";
import { useLongPress } from "@/lib/motion";
import { focusRing } from "@/lib/ui";

const ICONS = {
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  bell: (
    <>
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </>
  ),
  out: <path d="M8 16 17 7M9.5 7H17v7.5" />,
  right: <path d="m9 6 6 6-6 6" />,
  left: <path d="m15 6-6 6 6 6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="5.5" />
      <path d="m15.5 15.5 4 4" />
    </>
  ),
  trophy: <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" />,
  ticket: (
    <>
      <path d="M4.5 7.5a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v2a2.5 2.5 0 0 0 0 5v2a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-2a2.5 2.5 0 0 0 0-5v-2Z" />
      <path d="M14.5 8v8" strokeDasharray="1.4 2.1" />
    </>
  ),
} as const;

export const CineIcon = ({ name, className = "size-[18px]" }: { name: keyof typeof ICONS; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={cn("shrink-0", className)}
  >
    {ICONS[name]}
  </svg>
);

/** A section's name, what it is in a line, and where the rest lives. */
export const CineHeading = ({ id, title, aside, children }: { id: string; title: string; aside?: string; children?: ReactNode }) => (
  <div className="flex items-end justify-between gap-3">
    <div className="min-w-0">
      <h2 id={id} className="font-serif text-[1.625rem] font-semibold leading-[1.1] tracking-[-0.02em] text-paper lg:text-[2rem]">
        {title}
      </h2>
      {aside ? <p className="mt-[3px] text-[13px] text-[#a5adb6]">{aside}</p> : null}
    </div>
    {children ? <div className="flex shrink-0 items-center gap-2.5">{children}</div> : null}
  </div>
);

/** The film's own poster, blurred, as the light behind a card. */
export const PosterWash = ({ film, className, eager = false }: { film: Pick<CineFilm, "posterPath">; className?: string; eager?: boolean }) =>
  film.posterPath ? (
    <span aria-hidden="true" className={cn("cine-luz", className)}>
      <PosterImage name="" posterPath={film.posterPath} ratio="fill" tmdbSize="w185" sizes="185px" priority={eager} />
    </span>
  ) : null;

export const CineAvatar = ({ face, size }: { face: CineFace; size: TmdbPersonAvatarSize }) => (
  <TmdbPersonAvatar
    personId={face.id}
    name={face.name}
    profilePath={face.profilePath}
    size={size}
    className={face.history ? "cine-aro is-known" : "cine-aro"}
  />
);

/** «De Christopher Nolan 4.6★»: the ring and the stars only with someone you follow. */
export const FaceLine = ({ face, size = 28, className }: { face: CineFace; size?: TmdbPersonAvatarSize; className?: string }) => (
  <span className={cn("flex items-center gap-2 text-[13px] leading-[17px]", face.history ? "text-[var(--accent-tint)]" : "text-[#c4cad1]", className)}>
    <CineAvatar face={face} size={size} />
    <span className="min-w-0">
      {faceLabel(face)}
      {face.history ? <span className="ml-1.5 whitespace-nowrap font-semibold tabular-nums text-[#ffb08c]">{face.history.stars}</span> : null}
    </span>
  </span>
);

/**
 * A film's link: a tap opens its ficha, holding it (or right click) opens the same menu as
 * Buscar's results, anchored on the link.
 */
export const CineFilmLink = ({
  film,
  className,
  children,
  label,
  draggable,
}: {
  film: CineFilm;
  className?: string;
  children: ReactNode;
  label?: string;
  draggable?: boolean;
}) => {
  const { hrefFor, openMenu } = useCineActions();
  const ref = useRef<HTMLAnchorElement>(null);
  const firedRef = useRef(false);
  const open = (pointerType: string) => {
    if (!ref.current) {
      return;
    }
    firedRef.current = true;
    navigator.vibrate?.(8);
    openMenu(film, ref.current.getBoundingClientRect(), menuVia(pointerType));
  };
  const longPress = useLongPress(open);
  return (
    <Link
      ref={ref}
      href={hrefFor(film)}
      prefetch={false}
      aria-label={label}
      draggable={draggable}
      className={cn("select-none [-webkit-touch-callout:none]", className, focusRing)}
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
      {children}
    </Link>
  );
};

/** «Quiero ver» as glass; saved, the glass turns nearly white and says so. A second tap takes it out. */
export const SaveButton = ({ film, className }: { film: CineFilm; className?: string }) => {
  const { statusOf, remind, forget, pendingFor } = useCineActions();
  const status = statusOf(film);
  const saved = status === "watchlist";
  if (status === "watched") {
    return (
      <span className={cn("cine-cristal", className)}>
        <CineIcon name="check" /> Vista
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Quiero ver ${film.name}`}
      disabled={pendingFor(film)}
      onClick={() => (saved ? forget(film) : remind(film))}
      className={cn("cine-cristal press-scale", className, focusRing)}
    >
      <CineIcon name={saved ? "check" : "plus"} />
      {saved ? "En Quiero ver" : "Quiero ver"}
    </button>
  );
};

/** The round bell over an upcoming poster: Quiero ver, which arms the premiere alert. */
export const BellButton = ({ film }: { film: CineFilm }) => {
  const { statusOf, remind, forget, pendingFor } = useCineActions();
  const status = statusOf(film);
  if (status === "watched") {
    return null;
  }
  const saved = status === "watchlist";
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Avísame cuando se estrene ${film.name}`}
      disabled={pendingFor(film)}
      onClick={() => (saved ? forget(film) : remind(film))}
      className={cn("cine-disco is-sobre-poster press-scale absolute right-2 top-2 z-[2]", focusRing)}
    >
      <CineIcon name={saved ? "check" : "bell"} className="size-[19px]" />
    </button>
  );
};
