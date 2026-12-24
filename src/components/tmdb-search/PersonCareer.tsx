"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { AffinityChip } from "@/components/affinity/AffinityChip";
import { usePosterAmbientColor } from "@/components/coverflow/usePosterAmbientColor";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import type { SearchRowStatus, SearchRowWiring } from "@/components/tmdb-search/SearchResultRow";
import { useHoldMenu } from "@/components/tmdb-search/useHoldMenu";
import type { Platform } from "@/db";
import { characterInSpanish } from "@/lib/character-notes";
import { cn } from "@/lib/cn";
import { formatRuntime, formatStarScore, PLATFORM_SERVICE_LABEL, TITLE_KIND_LABEL } from "@/lib/labels";
import { careerKey, careerLabel, careerStart, longDate, type CareerFilm } from "@/lib/person-career";
import type { FilmographyEntry } from "@/lib/person-filmography";
import type { SearchResultFacts } from "@/lib/search-result-facts";
import { matchWatchProviderPlatform } from "@/lib/streaming-platforms";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import { diaryDayLabel } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

export type PersonStatusOf = (result: TmdbCatalogResult) => { titleId: string | null; status: SearchRowStatus };

/* The fan: how far (in poster widths), how small and how turned each poster is by its distance. */
const PHONE = { x: [0, 0.786, 1.295, 1.607], scale: [1, 0.78, 0.6, 0.46] };
const WIDE = { x: [0, 0.967, 1.683, 2.275, 2.75, 3.104], scale: [1, 0.8, 0.64, 0.52, 0.43, 0.36] };
const REACH = WIDE.x.length - 1;
const TURN_DEG = 27;
/** Pixels of horizontal movement before a press is a swipe. */
const SWIPE_SLOP = 10;
/** How long (ms) a flick keeps going, and the most films it skips. */
const FLICK_MS = 160;
const FLICK_MAX = 5;
/** Trackpad pixels per film. */
const WHEEL_STEP = 70;

const between = (table: readonly number[], distance: number) => {
  const at = Math.min(distance, table.length - 1);
  const low = Math.floor(at);
  const from = table[low]!;
  return from + ((table[low + 1] ?? from) - from) * (at - low);
};

/** Both widths ride as variables and CSS picks one, so the server's first paint is already right. */
const cardStyle = (offset: number): CSSProperties => {
  const distance = Math.abs(offset);
  const side = Math.sign(offset);
  return {
    "--x-phone": side * between(PHONE.x, distance),
    "--x-wide": side * between(WIDE.x, distance),
    "--s-phone": between(PHONE.scale, distance),
    "--s-wide": between(WIDE.scale, distance),
    "--turn": `${-side * Math.min(distance, 1) * TURN_DEG}deg`,
    "--dim": distance === 0 ? 0 : Math.min(0.33 * Math.min(distance, 1) + 0.13 * Math.max(0, distance - 1), 0.72),
    zIndex: 20 - Math.round(distance * 2),
    opacity: distance > REACH ? 0 : 1,
  } as CSSProperties;
};

/** The user's platform, else the first subscription in Mexico when we know its logo. */
export const platformOf = (facts: SearchResultFacts | null): { platform: Platform | null; name: string } | null => {
  if (!facts || facts.providersPending) return null;
  if (facts.minePlatform) return { platform: facts.minePlatform, name: PLATFORM_SERVICE_LABEL[facts.minePlatform] };
  if (!facts.platform) return null;
  return { platform: matchWatchProviderPlatform({ providerId: -1, name: facts.platform }), name: facts.platform };
};

const CarouselPoster = ({
  entry,
  offset,
  href,
  facts,
  onPick,
  rows,
}: {
  entry: FilmographyEntry;
  offset: number;
  href: string;
  facts: SearchResultFacts | null;
  onPick: () => void;
  rows: SearchRowWiring;
}) => {
  const center = Math.abs(offset) < 0.5;
  const { ref, holdProps } = useHoldMenu(entry, center ? rows.onMenu : undefined);
  const where = platformOf(facts);
  const label = [entry.name, facts?.imdbRating != null ? `IMDb ${facts.imdbRating.toFixed(1)}` : null, where ? `en ${where.name}` : null]
    .filter(Boolean)
    .join(", ");
  return (
    <Link
      ref={ref}
      href={href}
      prefetch={false}
      draggable={false}
      aria-label={`${label}. Abrir ficha`}
      aria-hidden={!center || undefined}
      tabIndex={center ? 0 : -1}
      data-career-poster={center ? "center" : "side"}
      style={cardStyle(offset)}
      {...holdProps}
      onClick={(event) => {
        if (center) {
          rows.onOpen(entry);
          return;
        }
        event.preventDefault();
        onPick();
      }}
      className={cn("persona-card", focusRing)}
    >
      <span className="persona-card-face">
        <PosterImage name={entry.name} posterPath={entry.posterPath} ratio="fill" sizes="240px" responsive priority={center} />
      </span>
      {facts?.imdbRating != null ? (
        <span className="persona-badge is-imdb" aria-hidden="true">
          <span className="text-[0.78125rem] text-[var(--imdb)]">IMDb</span>
          {facts.imdbRating.toFixed(1)}
        </span>
      ) : null}
      {where ? (
        where.platform ? (
          <span className="persona-badge is-logo" aria-hidden="true">
            <PlatformLogo platform={where.platform} size={34} className="rounded-[9px]" />
          </span>
        ) : (
          <span className="persona-badge is-name" aria-hidden="true">
            <span className="max-w-28 truncate">{where.name}</span>
          </span>
        )
      ) : null}
    </Link>
  );
};

const Arrow = ({ side, onClick, disabled }: { side: "prev" | "next"; onClick: () => void; disabled: boolean }) => (
  <button
    type="button"
    aria-label={side === "prev" ? "Película anterior" : "Película siguiente"}
    onClick={onClick}
    // aria-disabled keeps the focus when the last film is reached.
    aria-disabled={disabled || undefined}
    className={cn("persona-arrow persona-glass press-scale", side === "prev" ? "is-prev" : "is-next", focusRing)}
  >
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={side === "prev" ? "m15 18-6-6 6-6" : "m9 6 6 6-6 6"} />
    </svg>
  </button>
);

/** Swipe, trackpad, arrows, keys or a tap on a side poster: they all end on one film. */
const Carousel = ({
  films,
  index,
  onIndex,
  statusOf,
  rows,
}: {
  films: readonly CareerFilm[];
  index: number;
  onIndex: (index: number) => void;
  statusOf: PersonStatusOf;
  rows: SearchRowWiring;
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  /** How far the finger has moved the row, in films; null when it is at rest. */
  const [drag, setDrag] = useState<number | null>(null);
  const press = useRef<{ id: number; x: number; y: number; lastX: number; lastAt: number; speed: number; swiping: boolean } | null>(null);
  const swiped = useRef(false);
  const last = films.length - 1;
  const clamp = (value: number) => Math.max(0, Math.min(last, value));
  const go = (next: number) => onIndex(clamp(next));

  const stepPx = () => (trackRef.current?.querySelector<HTMLElement>(".persona-card")?.offsetWidth ?? 224) * 0.85;

  const onPointerDown = (event: PointerEvent) => {
    swiped.current = false;
    if (event.button !== 0) return;
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastAt: event.timeStamp, speed: 0, swiping: false };
  };
  const onPointerMove = (event: PointerEvent) => {
    const now = press.current;
    if (!now || now.id !== event.pointerId) return;
    const dx = event.clientX - now.x;
    if (!now.swiping) {
      if (Math.abs(dx) < SWIPE_SLOP || Math.abs(dx) < Math.abs(event.clientY - now.y)) return;
      now.swiping = true;
      swiped.current = true;
      trackRef.current?.setPointerCapture(event.pointerId);
    }
    const elapsed = Math.max(1, event.timeStamp - now.lastAt);
    now.speed = 0.6 * ((event.clientX - now.lastX) / elapsed) + 0.4 * now.speed;
    now.lastX = event.clientX;
    now.lastAt = event.timeStamp;
    const moved = -dx / stepPx();
    // Past either end the row gives a little and comes back.
    const over = index + moved - clamp(index + moved);
    setDrag(moved - over * 0.75);
  };
  const onPointerEnd = (event: PointerEvent) => {
    const now = press.current;
    press.current = null;
    if (!now?.swiping) return;
    setDrag(null);
    if (event.type === "pointercancel") return;
    const moved = -(event.clientX - now.x) / stepPx();
    const resting = event.timeStamp - now.lastAt > 80;
    const flick = resting ? 0 : (-now.speed * FLICK_MS) / stepPx();
    const target = Math.round(moved + Math.max(-FLICK_MAX, Math.min(FLICK_MAX, flick)));
    // A short, clear swipe always moves one film.
    go(index + (target === 0 && Math.abs(moved) > 0.18 ? Math.sign(moved) : target));
  };

  const goRef = useRef<(delta: number) => void>(() => undefined);
  useEffect(() => {
    goRef.current = (delta) => go(index + delta);
  });
  useEffect(() => {
    const node = trackRef.current;
    if (!node) return;
    let carried = 0;
    let idle = 0;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      // Sideways on a trackpad moves the row, not the browser's history.
      event.preventDefault();
      carried += event.deltaX;
      window.clearTimeout(idle);
      idle = window.setTimeout(() => (carried = 0), 140);
      if (Math.abs(carried) >= WHEEL_STEP) {
        goRef.current(Math.sign(carried));
        carried = 0;
      }
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearTimeout(idle);
      node.removeEventListener("wheel", onWheel);
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    go(target);
    // The focused poster is moving away: the group keeps the focus.
    trackRef.current?.focus({ preventScroll: true });
  };

  const position = index + (drag ?? 0);
  return (
    <div
      ref={trackRef}
      role="group"
      aria-roledescription="carrusel"
      aria-label="Su carrera, de la primera a la última"
      tabIndex={-1}
      data-dragging={drag !== null || undefined}
      className="persona-track"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={(event: MouseEvent) => {
        if (swiped.current) {
          swiped.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      {films.map((film, at) =>
        Math.abs(at - position) > REACH + 1.5 ? null : (
          <CarouselPoster
            key={careerKey(film.entry)}
            entry={film.entry}
            offset={at - position}
            href={rows.hrefFor(film.entry, statusOf(film.entry).titleId)}
            facts={rows.factsFor?.(film.entry) ?? null}
            onPick={() => go(at)}
            rows={rows}
          />
        ),
      )}
    </div>
  );
};

const mainButtonClass = cn(
  "press-scale inline-flex h-[3.25rem] min-w-[min(11.5rem,50vw)] items-center justify-center rounded-full bg-paper px-6 text-base font-semibold whitespace-nowrap text-ink aria-busy:opacity-70 sm:min-w-[12.5rem]",
  focusRing,
);

const circleClass = (on: boolean) =>
  cn(
    "press-scale flex size-[3.25rem] shrink-0 items-center justify-center rounded-full transition-colors duration-[var(--duration-hover)] aria-busy:opacity-70",
    on ? "bg-paper text-ink" : "persona-glass text-paper",
    focusRing,
  );

const Glyph = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" className="size-[1.3125rem]" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
const BookmarkGlyph = () => (
  <Glyph>
    <path d="M7 4.5h10.5a1 1 0 0 1 1 1V20L12.25 16.5 6 20V5.5a1 1 0 0 1 1-1Z" />
  </Glyph>
);
const EyeGlyph = () => (
  <Glyph>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </Glyph>
);

/** One white button for what makes sense now, and glass circles that turn white while on. */
const FilmActions = ({ film, titleId, status, rows }: { film: CareerFilm; titleId: string | null; status: SearchRowStatus; rows: SearchRowWiring }) => {
  const { entry, upcoming } = film;
  const href = rows.hrefFor(entry, titleId);
  const saving = rows.savingFor?.(entry) ?? null;
  const saved = status === "watchlist";
  const log = rows.logFor?.(entry) ?? null;
  const toggleSaved = () => {
    if (saving) return;
    if (saved) rows.onRemoveWatchlist?.(entry);
    else rows.onAdd?.(entry, "watchlist");
  };

  if (upcoming) {
    // The release alert covers dated films; without a date it is a plain Quiero ver.
    const alert = entry.kind === "MOVIE" && entry.date !== null;
    return (
      <button type="button" aria-pressed={saved} aria-busy={saving !== null || undefined} onClick={toggleSaved} className={cn(mainButtonClass, saved && "persona-glass bg-transparent text-paper")}>
        {saved ? (alert ? "Te avisamos" : "En Quiero ver") : alert ? "Avísame" : "Quiero ver"}
      </button>
    );
  }
  if (log) {
    return (
      <button type="button" disabled={log.logged || log.pending} onClick={log.onLog} className={cn(mainButtonClass, "disabled:opacity-70")}>
        {log.logged ? "Registrada" : log.pending ? "Anotando…" : "Registrar vista"} · {diaryDayLabel(log.date)}
      </button>
    );
  }
  if (status === "watched") {
    return (
      <>
        <Link href={href} prefetch={false} onClick={() => rows.onOpen(entry)} className={mainButtonClass}>
          Abrir ficha
        </Link>
        <Link href={href} prefetch={false} onClick={() => rows.onOpen(entry)} aria-label="Vista. Cambiar tu nota o la fecha en la ficha" className={circleClass(true)}>
          <EyeGlyph />
        </Link>
      </>
    );
  }
  const tonight = titleId !== null && titleId === rows.pinnedTitleId;
  return (
    <>
      {tonight ? (
        <Link href="/" className={mainButtonClass}>
          Es la de hoy
        </Link>
      ) : (
        <button type="button" aria-busy={saving === "tonight" || undefined} onClick={() => (saving ? undefined : rows.onPinTonight?.(entry))} className={mainButtonClass}>
          Esta noche
        </button>
      )}
      <button type="button" aria-label="Quiero ver" aria-pressed={saved} aria-busy={saving === "watchlist" || undefined} onClick={toggleSaved} className={circleClass(saved)}>
        <BookmarkGlyph />
      </button>
      <button
        type="button"
        aria-label="Marcar como vista"
        aria-busy={saving === "watched" || undefined}
        onClick={() => (saving ? undefined : rows.onAdd?.(entry, "watched"))}
        className={circleClass(false)}
      >
        <EyeGlyph />
      </button>
    </>
  );
};

const FilmDetails = ({
  film,
  isStart,
  seen,
  today,
  statusOf,
  rows,
}: {
  film: CareerFilm;
  isStart: boolean;
  seen: number;
  today: string;
  statusOf: PersonStatusOf;
  rows: SearchRowWiring;
}) => {
  const { entry, upcoming } = film;
  const { titleId, status } = statusOf(entry);
  const facts = rows.factsFor?.(entry) ?? null;
  const label = careerLabel(film, { status, watchedOn: facts?.watched?.on ?? null, isStart, seen, today });
  // «Lo próximo» already took the label: the date goes under the title.
  const when = upcoming ? (isStart && entry.date ? `Se estrena el ${longDate(entry.date, today)}` : entry.year ? null : "Sin fecha") : null;
  const meta = [
    when ?? (entry.year ? String(entry.year) : null),
    formatRuntime(facts?.runtimeMinutes),
    entry.kind === "SERIES" ? TITLE_KIND_LABEL.SERIES : null,
    facts?.genre,
  ].filter(Boolean);
  const rating = status === "watched" ? (facts?.watched?.rating ?? null) : null;
  const affinity = !upcoming && status !== "watched" ? facts?.affinity : null;
  return (
    <div className="flex flex-col items-center gap-[1.125rem] text-center">
      <div className="persona-film" aria-live="polite">
        <p className="text-sm leading-[1.125rem] font-semibold text-paper">{label}</p>
        <h3 className="persona-film-title font-serif">
          <Link href={rows.hrefFor(entry, titleId)} prefetch={false} onClick={() => rows.onOpen(entry)} className={cn("rounded-sm", focusRing)}>
            {entry.name}
          </Link>
        </h3>
        <p className="min-h-[1.375rem] text-[0.90625rem] leading-[1.375rem] text-paper/80">{meta.join(" · ")}</p>
        {entry.character ? <p className="text-[0.90625rem] leading-[1.375rem] text-paper/80">Como {characterInSpanish(entry.character)}</p> : null}
        <p className="flex min-h-[1.375rem] items-center justify-center text-[0.90625rem] leading-[1.375rem]">
          {rating !== null ? (
            <span className="text-paper">
              Tu nota <span className="font-semibold text-star">★ {formatStarScore(rating)}</span>
            </span>
          ) : affinity ? (
            <AffinityChip level={affinity.level} label={affinity.label} lowConfidence={affinity.lowConfidence} className="text-[0.90625rem]" />
          ) : null}
        </p>
      </div>
      <div className="flex min-h-[3.25rem] w-full items-center justify-center gap-2.5">
        <FilmActions key={careerKey(entry)} film={film} titleId={titleId} status={status} rows={rows} />
      </div>
    </div>
  );
};

/** The film each person was left on, for «atrás» from a ficha (this visit only). */
const lastFilm = new Map<string, string>();

/** The career as one row of posters, oldest to newest, open on the film that comes next for you. */
export const PersonCareer = ({
  id,
  films,
  seen,
  today,
  statusOf,
  rows,
  footer,
}: {
  /** Person and role. */
  id: string;
  films: readonly CareerFilm[];
  seen: number;
  today: string;
  statusOf: PersonStatusOf;
  rows: SearchRowWiring;
  footer: ReactNode;
}) => {
  // Decided once: marking a film or a late rating never moves the row under the finger.
  const [start] = useState(() => careerStart(films, (entry) => statusOf(entry).status));
  const [index, setIndex] = useState(() => {
    const left = lastFilm.get(id);
    const at = left ? films.findIndex((film) => careerKey(film.entry) === left) : -1;
    return at >= 0 ? at : start;
  });
  const film = films[Math.min(index, films.length - 1)]!;
  const pick = (next: number) => {
    setIndex(next);
    lastFilm.set(id, careerKey(films[next]!.entry));
  };
  const { cssRgb } = usePosterAmbientColor(film.entry.posterPath);
  return (
    <section aria-label="Su carrera" className="persona-career" style={{ "--persona-glow": `rgb(${cssRgb})` } as CSSProperties}>
      <Carousel films={films} index={index} onIndex={pick} statusOf={statusOf} rows={rows} />
      <div className="persona-details">
        <FilmDetails film={film} isStart={index === start} seen={seen} today={today} statusOf={statusOf} rows={rows} />
        {films.length > 1 ? (
          <>
            <Arrow side="prev" disabled={index === 0} onClick={() => pick(Math.max(0, index - 1))} />
            <Arrow side="next" disabled={index === films.length - 1} onClick={() => pick(Math.min(films.length - 1, index + 1))} />
          </>
        ) : null}
      </div>
      {footer}
    </section>
  );
};
