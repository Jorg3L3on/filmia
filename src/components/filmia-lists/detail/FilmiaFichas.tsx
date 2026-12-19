"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type KeyboardEvent, type ReactNode, type TouchEvent, type WheelEvent } from "react";
import { addFilmiaListToWatchlist, removeFilmiaTitleFromWatchlist, setFilmiaTitleSeen } from "@/app/listas/filmia/[slug]/actions";
import { CriticsPill } from "@/components/CriticsPill";
import { PersonFaceCircle } from "@/components/ficha/PersonFace";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { isOnMyPlatforms } from "@/lib/filmia-lists/ficha";
import type { FilmiaListTitle } from "@/lib/filmia-lists/read";
import { buildPersonSearchHref } from "@/lib/person-filmography";
import { previewFichaHref } from "@/lib/title-preview";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { buttonClass, focusRing } from "@/lib/ui";
import { fichaPillClass } from "./pill";

/** One wheel or swipe moves one film; the motion takes this long, so faster input waits. */
const STEP_MS = 650;
const SWIPE_PX = 32;
const EASE = "duration-[650ms] ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:duration-0";

const two = (n: number) => String(n).padStart(2, "0");

/** Where a card sits in the strip, in card heights from the centre, and how big and bright it is. */
const placeOf = (d: number) => {
  const ad = Math.abs(d);
  const k = ad === 0 ? 0 : ad === 1 ? 1 : 1.78 + (ad - 2);
  return { k: Math.sign(d) * k, scale: ad === 0 ? 1 : ad === 1 ? 0.76 : 0.56, opacity: ad === 0 ? 1 : ad === 1 ? 0.55 : ad === 2 ? 0.22 : 0 };
};

type Props = {
  slug: string;
  items: FilmiaListTitle[];
  /** FIL-I87-3 · only for the admin: the editor of this list, shown as a last card in the strip. */
  editHref?: string | null;
  /** FIL-90 · they saved their services, so «En mis plataformas» can filter the strip. */
  hasPlatforms?: boolean;
};

/**
 * FIL-I87-2 · the «Fichas» view of a Filmia list (Jorge, 2026-12-18: only Filmia lists use it).
 * Left, a vertical strip of posters: the active one in the middle, its neighbours peeking above
 * and below, moved by wheel, swipe, ↑ ↓ or a tap on a neighbour. Right, that film's ficha: its
 * backdrop fixed on top, scores, synopsis, awards, «Antes de verla» (the list's note), where to
 * watch it and who made it. «Quiero verla» and «Ya la vi» stay at the bottom. A tap on the active
 * poster opens the full ficha.
 */
export const FilmiaFichas = ({ slug, items: all, editHref = null, hasPlatforms = false }: Props) => {
  const router = useRouter();
  // FIL-90 · «En mis plataformas»: only the films included in a service they have.
  const [mineOnly, setMineOnly] = useState(false);
  const mineCount = useMemo(() => all.filter((item) => isOnMyPlatforms(item.ficha)).length, [all]);
  const items = useMemo(() => (mineOnly ? all.filter((item) => isOnMyPlatforms(item.ficha)) : all), [all, mineOnly]);
  const count = items.length;
  const slots = count + (editHref ? 1 : 0);
  const [active, setActive] = useState(0);
  const [scrollY, setScrollY] = useState(0);
  const [queued, setQueued] = useState(() => new Set(all.filter((item) => item.queued).map((item) => item.catalogId)));
  const [seen, setSeen] = useState(() => new Set(all.filter((item) => item.seen).map((item) => item.catalogId)));
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const lastMove = useRef(0);
  const touchY = useRef<number | null>(null);
  const cards = useRef<Array<HTMLButtonElement | HTMLAnchorElement | null>>([]);
  const focusAfterMove = useRef(false);

  // The active card is a link and the others are buttons, so it re-mounts: focus it after the render.
  useEffect(() => {
    if (!focusAfterMove.current) return;
    focusAfterMove.current = false;
    cards.current[active]?.focus({ preventScroll: true });
  }, [active]);

  const go = useCallback(
    (next: number, focus = false) => {
      const target = Math.max(0, Math.min(slots - 1, next));
      setActive(target);
      setScrollY(0);
      focusAfterMove.current = focus;
    },
    [slots],
  );

  const step = (direction: number) => {
    const now = Date.now();
    if (now - lastMove.current < STEP_MS) return;
    lastMove.current = now;
    go(active + direction);
  };

  const onWheel = (event: WheelEvent) => {
    if (Math.abs(event.deltaY) < 12) return;
    step(event.deltaY > 0 ? 1 : -1);
  };
  const onTouchStart = (event: TouchEvent) => {
    touchY.current = event.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchY.current;
    touchY.current = null;
    const end = event.changedTouches[0]?.clientY;
    if (start == null || end == null || Math.abs(end - start) < SWIPE_PX) return;
    go(active + (end < start ? 1 : -1));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    go(active + (event.key === "ArrowDown" ? 1 : -1), true);
  };

  const run = (key: string, work: () => Promise<{ ok: true } | { ok: false; error: string }>, apply: () => void, note: string) => {
    setBusy(key);
    setMessage(null);
    startTransition(async () => {
      const result = await work();
      setBusy(null);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      apply();
      setMessage(note);
    });
  };

  const current = active < count ? items[active] : null;
  const toggleWant = (item: FilmiaListTitle) => {
    const on = queued.has(item.catalogId);
    run(
      `want:${item.catalogId}`,
      async () => (on ? removeFilmiaTitleFromWatchlist(slug, item.catalogId) : addFilmiaListToWatchlist(slug, item.catalogId)),
      () =>
        setQueued((set) => {
          const next = new Set(set);
          if (on) next.delete(item.catalogId);
          else next.add(item.catalogId);
          return next;
        }),
      on ? `Quitamos ${item.name} de Quiero ver.` : `${item.name} está en Quiero ver.`,
    );
  };
  const toggleSeen = (item: FilmiaListTitle) => {
    const on = seen.has(item.catalogId);
    run(
      `seen:${item.catalogId}`,
      () => setFilmiaTitleSeen(slug, item.catalogId, !on),
      () =>
        setSeen((set) => {
          const next = new Set(set);
          if (on) next.delete(item.catalogId);
          else next.add(item.catalogId);
          return next;
        }),
      on ? `${item.name} ya no está marcada como vista.` : `Marcamos ${item.name} como vista.`,
    );
  };
  const addAll = () => {
    const addable = all.filter((item) => !seen.has(item.catalogId) && !queued.has(item.catalogId));
    setBusy("all");
    setMessage(null);
    startTransition(async () => {
      const result = await addFilmiaListToWatchlist(slug);
      setBusy(null);
      if (!result.ok) return setMessage(result.error);
      setQueued((set) => new Set([...set, ...addable.map((item) => item.catalogId)]));
      setMessage(result.added === 1 ? "Sumamos 1 título a Quiero ver." : `Sumamos ${result.added} títulos a Quiero ver.`);
    });
  };
  const addable = all.some((item) => !seen.has(item.catalogId) && !queued.has(item.catalogId));
  const toggleMine = () => {
    setMineOnly((on) => !on);
    setActive(0);
    setScrollY(0);
  };
  const edge = active === 0 ? -1 : active === slots - 1 && slots > 1 ? 1 : 0;
  const glow = current ? tmdbPosterUrl(current.posterPath, "w185") : null;

  const ctaButtons = current ? (
              <div className="pointer-events-auto flex items-center gap-2 sm:max-w-md">
                <button
                  type="button"
                  onClick={() => toggleWant(current)}
                  // A film they saw is not added to Quiero ver (like «Todas a Quiero ver»); the eye undoes it.
                  disabled={busy !== null || (seen.has(current.catalogId) && !queued.has(current.catalogId))}
                  aria-pressed={queued.has(current.catalogId)}
                  className={cn(
                    "press-scale inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border px-5 text-[15px] font-semibold tracking-[-0.01em] transition-colors disabled:opacity-70",
                    focusRing,
                    queued.has(current.catalogId)
                      ? "border-[#3dd68c]/40 bg-[#3dd68c]/12 text-[#3dd68c] hover:bg-[#3dd68c]/16"
                      : seen.has(current.catalogId)
                        ? "border-white/12 bg-white/[0.05] text-fog backdrop-blur disabled:opacity-100"
                        : "border-white/20 bg-gradient-to-b from-[#ff9466] to-accent text-ink shadow-[0_10px_24px_-12px_rgb(255_122_69/0.9),inset_0_1px_0_rgb(255_255_255/0.35)] hover:from-[#ffa07a]",
                  )}
                >
                  <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    {queued.has(current.catalogId) || seen.has(current.catalogId) ? (
                      <path d="M20 6 9 17l-5-5" />
                    ) : (
                      <>
                        <path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                        <path d="M12 7v6M9 10h6" />
                      </>
                    )}
                  </svg>
                  {queued.has(current.catalogId) ? "En Quiero ver" : seen.has(current.catalogId) ? "Ya la viste" : "Quiero verla"}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSeen(current)}
                  disabled={busy !== null}
                  aria-pressed={seen.has(current.catalogId)}
                  aria-label={`Ya vi ${current.name}`}
                  title="Ya la vi"
                  className={cn(
                    "press-scale inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold backdrop-blur transition-colors disabled:opacity-70",
                    focusRing,
                    seen.has(current.catalogId) ? "border-paper bg-paper text-ink" : "border-white/12 bg-white/[0.05] text-paper hover:border-white/25 hover:bg-white/[0.09]",
                  )}
                >
                  <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <span className="hidden sm:inline">{seen.has(current.catalogId) ? "Vista" : "Ya la vi"}</span>
                </button>
              </div>
  ) : null;

  return (
    <section data-part="filmia-fichas" aria-label="Películas de la lista" className="space-y-3">
      <div className="relative z-10 flex items-center gap-2" data-part="filmia-fichas-toolbar">
        {hasPlatforms ? (
          // FIL-90 · which films the strip shows: all of them, or the ones in their services.
          <div role="group" aria-label="Qué películas mostrar" className="grid min-w-0 flex-1 grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1 sm:max-w-sm">
            <button type="button" onClick={() => mineOnly && toggleMine()} aria-pressed={!mineOnly} className={segmentClass(!mineOnly)}>
              Todas
              <span className={cn("tabular-nums", !mineOnly ? "text-ink/55" : "text-faint")}>{all.length}</span>
            </button>
            <button
              type="button"
              onClick={() => !mineOnly && toggleMine()}
              aria-pressed={mineOnly}
              aria-label={`Solo las que están en mis plataformas (${mineCount})`}
              data-part="filmia-fichas-mine"
              className={segmentClass(mineOnly)}
            >
              <span className="truncate">Mis plataformas</span>
              <span className={cn("tabular-nums", mineOnly ? "text-ink/55" : "text-faint")}>{mineCount}</span>
            </button>
          </div>
        ) : null}
        <button
          type="button"
          onClick={addAll}
          disabled={!addable || busy !== null}
          aria-label={addable ? "Todas a Quiero ver" : "Todas están en Quiero ver"}
          title={addable ? "Todas a Quiero ver" : "Todas están en Quiero ver"}
          data-part="filmia-fichas-add-all"
          className={cn(
            "press-scale inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border text-[13px] font-semibold transition-colors disabled:cursor-not-allowed",
            focusRing,
            hasPlatforms ? "w-10 sm:w-auto sm:px-4" : "px-4",
            addable ? "border-accent/50 bg-accent/12 text-accent hover:bg-accent/20" : "border-white/10 bg-white/[0.04] text-[#3dd68c]",
            busy === "all" && "cursor-wait opacity-60",
          )}
        >
          <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            {addable ? (
              <>
                <path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                <path d="M12 7v6M9 10h6" />
              </>
            ) : (
              <path d="M20 6 9 17l-5-5" />
            )}
          </svg>
          <span className={hasPlatforms ? "hidden sm:inline" : undefined}>{addable ? "Todas a Quiero ver" : "Todas en Quiero ver"}</span>
        </button>
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-fog empty:hidden">
        {message}
      </p>

      {mineOnly && count === 0 ? (
        <div data-part="filmia-fichas-empty" className="flex flex-col items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <p className="font-serif text-2xl text-paper">Ninguna está en tus plataformas</p>
          <p className="max-w-md text-fog">Ninguna película de esta lista está incluida hoy en los servicios que guardaste. Algunas se pueden rentar o comprar.</p>
          <button type="button" onClick={toggleMine} className={fichaPillClass()}>
            Ver las {all.length}
          </button>
        </div>
      ) : (
      <div
        data-part="filmia-fichas-stage"
        className="relative isolate grid h-[max(34rem,calc(100dvh-13rem))] grid-cols-[5.75rem_minmax(0,1fr)] gap-3.5 overflow-clip [--edge:0.86] [--step:0.98] sm:h-[max(40rem,calc(100dvh-11rem))] sm:grid-cols-[18.75rem_minmax(0,1fr)] sm:gap-10 sm:[--edge:0.08] sm:[--step:0.89]"
      >
        {/* The Inicio light, tinted by the active poster. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          {glow ? (
            // eslint-disable-next-line @next/next/no-img-element -- a blurred colour wash, not content
            <img key={glow} src={glow} alt="" className="absolute -left-1/4 top-[10%] h-4/5 w-3/4 object-cover opacity-30 blur-3xl saturate-150 [mask-image:radial-gradient(closest-side,#000_35%,transparent)]" />
          ) : null}
          <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_10%_0%,rgb(255_122_69/0.14),transparent_70%),radial-gradient(50%_40%_at_100%_100%,rgb(143_217_205/0.08),transparent_70%)]" />
        </div>

        {/* Strip */}
        <div className="relative">
        <div
          className="absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,#000_14%,#000_86%,transparent)]"
          onWheel={onWheel}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onKeyDown={onKeyDown}
          data-part="filmia-fichas-strip"
        >
          <ol className="contents">
            {items.map((item, index) => {
              const d = index - active;
              const place = placeOf(d);
              const href = item.ficha.tmdbId ? previewFichaHref(item.kind, item.ficha.tmdbId) : null;
              const style = {
                "--k": place.k,
                "--e": edge,
                transform: `translateY(calc(-50% + (var(--k) * var(--step) + var(--e) * var(--edge)) * 100%)) scale(${place.scale})`,
                opacity: place.opacity,
              } as CSSProperties;
              const card = cn(
                "absolute left-0 top-1/2 block aspect-[2/3] w-full overflow-hidden rounded-xl bg-well shadow-[0_24px_48px_-20px_rgb(0_0_0/0.9)] transition-[transform,opacity] sm:rounded-2xl",
                EASE,
                focusRing,
                d === 0 ? "z-10 ring-1 ring-white/15" : "z-0",
                Math.abs(d) > 2 && "pointer-events-none",
              );
              const inner = (
                <>
                  <span className={cn("absolute inset-0 block transition-transform", EASE)} style={{ transform: `translateY(${Math.max(-2, Math.min(2, d)) * -6}%) scale(1.14)` }}>
                    <PosterImage name={item.name} posterPath={item.posterPath} sizes="(max-width: 640px) 112px, 300px" tmdbSize="w500" ratio="fill" className="h-full rounded-none" priority={Math.abs(d) <= 1} />
                  </span>
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-paper backdrop-blur sm:left-3 sm:top-3 sm:px-2 sm:text-xs">{two(index + 1)}</span>
                  {d === 0 && href ? (
                    <span className="absolute bottom-2 right-2 hidden rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-paper backdrop-blur sm:block">Ver ficha ↗</span>
                  ) : null}
                </>
              );
              return (
                <li key={item.catalogId}>
                  {d === 0 && href ? (
                    <Link
                      ref={(node) => {
                        cards.current[index] = node;
                      }}
                      href={href}
                      aria-current="true"
                      aria-label={`${item.name}: abrir la ficha completa`}
                      className={card}
                      style={style}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <button
                      ref={(node) => {
                        cards.current[index] = node;
                      }}
                      type="button"
                      tabIndex={Math.abs(d) > 2 ? -1 : 0}
                      aria-current={d === 0 ? "true" : undefined}
                      aria-label={d === 0 ? item.name : `Ver ${item.name}`}
                      onClick={() => (d === 0 ? undefined : go(index))}
                      className={card}
                      style={style}
                    >
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
            {editHref ? (
              <li>
                {(() => {
                  const d = count - active;
                  const place = placeOf(d);
                  return (
                    <button
                      ref={(node) => {
                        cards.current[count] = node;
                      }}
                      type="button"
                      data-part="filmia-fichas-add"
                      aria-current={d === 0 ? "true" : undefined}
                      aria-label="Añadir películas a la lista"
                      onClick={() => (d === 0 ? router.push(editHref) : go(count))}
                      className={cn(
                        "absolute left-0 top-1/2 flex aspect-[2/3] w-full flex-col items-center justify-center gap-3 rounded-xl border-[1.5px] border-dashed px-2 text-center transition-[transform,opacity] sm:rounded-2xl",
                        EASE,
                        focusRing,
                        d === 0 ? "border-accent bg-accent/10" : "border-white/25 bg-well/60",
                      )}
                      style={
                        {
                          "--k": place.k,
                          "--e": edge,
                          transform: `translateY(calc(-50% + (var(--k) * var(--step) + var(--e) * var(--edge)) * 100%)) scale(${place.scale})`,
                          opacity: place.opacity,
                        } as CSSProperties
                      }
                    >
                      <span aria-hidden className="grid size-10 place-items-center rounded-full bg-accent text-2xl leading-none text-ink shadow-[0_10px_24px_-10px_rgb(255_122_69/0.8)] sm:size-14 sm:text-3xl">
                        +
                      </span>
                      <span className="text-xs font-semibold text-paper sm:text-base">Añadir películas</span>
                    </button>
                  );
                })()}
              </li>
            ) : null}
          </ol>
        </div>
          {/* Progress rail, outside the fade so it is never hidden. */}
          <span aria-hidden className="absolute -right-2 top-1/4 h-1/2 w-0.5 rounded-full bg-white/10 sm:-right-5">
            <span
              className={cn("absolute inset-x-0 top-0 block rounded-full bg-accent transition-transform", EASE)}
              style={{ height: `${100 / Math.max(1, count)}%`, transform: `translateY(${Math.min(active, count - 1) * 100}%)` }}
            />
          </span>
        </div>

        {/* Ficha */}
        <div className="relative min-w-0" data-part="filmia-fichas-panel">
          {/* The backdrop stays put while the ficha scrolls, and dims. */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-52 overflow-hidden rounded-2xl [mask-image:linear-gradient(to_bottom,#000_40%,transparent)] sm:h-80" style={{ opacity: Math.max(0.14, 1 - scrollY / 260) }}>
            {items.map((item, index) =>
              item.ficha.backdropUrl && Math.abs(index - active) <= 1 ? (
                <Image
                  key={item.catalogId}
                  src={item.ficha.backdropUrl}
                  alt=""
                  fill
                  unoptimized
                  loading={index === active ? "eager" : "lazy"}
                  sizes="(max-width: 640px) 60vw, 800px"
                  className={cn("object-cover transition-opacity duration-700 motion-reduce:duration-0", index === active ? "opacity-100" : "opacity-0")}
                />
              ) : null,
            )}
          </div>

          {items.map((item, index) => {
            const d = index - active;
            const near = Math.abs(d) <= 1;
            return (
              <article
                key={item.catalogId}
                aria-hidden={d !== 0}
                inert={d !== 0}
                onScroll={d === 0 ? (event) => setScrollY(event.currentTarget.scrollTop) : undefined}
                className={cn(
                  "absolute inset-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [mask-image:linear-gradient(to_bottom,transparent,#000_1.75rem)] transition-[transform,opacity]",
                  EASE,
                  d === 0 ? "opacity-100" : "pointer-events-none opacity-0",
                  Math.abs(d) > 1 && "invisible",
                )}
                style={{ transform: `translateY(${Math.max(-1, Math.min(1, d)) * 100}%)` }}
                data-part={d === 0 ? "filmia-ficha-active" : undefined}
              >
                {near ? <Ficha item={item} index={index} count={count} cta={d === 0 ? ctaButtons : null} /> : null}
              </article>
            );
          })}

          {editHref ? (
            <article
              aria-hidden={active !== count}
              inert={active !== count}
              className={cn("absolute inset-0 flex flex-col justify-center gap-4 transition-[transform,opacity]", EASE, active === count ? "opacity-100" : "pointer-events-none opacity-0")}
              style={{ transform: `translateY(${Math.max(-1, Math.min(1, count - active)) * 100}%)` }}
            >
              <p className="text-xs font-semibold tracking-[0.12em] text-accent uppercase">Añadir a la lista</p>
              <h2 className="font-serif text-3xl leading-tight text-paper sm:text-5xl">¿Falta alguna?</h2>
              <p className="max-w-md text-fog">Suma una o varias películas desde el editor de la lista. Cada una llega con su ficha: premios, dónde verla y reparto.</p>
              <Link href={editHref} className={buttonClass({ variant: "primary", className: "self-start" })}>
                Abrir el editor
              </Link>
            </article>
          ) : null}

        </div>

          {current ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-canvas from-45% via-canvas/90 to-transparent pt-12 pb-1 sm:hidden" data-part="filmia-fichas-cta">
              {ctaButtons}
            </div>
          ) : null}
      </div>
      )}
    </section>
  );
};

const segmentClass = (on: boolean) =>
  cn(
    "inline-flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors duration-[var(--duration-hover)]",
    focusRing,
    on ? "bg-paper text-ink shadow-[0_4px_14px_-6px_rgb(0_0_0/0.6)]" : "text-fog hover:text-paper",
  );

const sectionTitle = "text-[11px] font-semibold tracking-[0.12em] text-fog uppercase";

/** One film's ficha. Only the active film and its neighbours are drawn. */
const Ficha = ({ item, index, count, cta }: { item: FilmiaListTitle; index: number; count: number; cta: ReactNode }) => {
  const { ficha } = item;
  const facts = [...ficha.genres, ficha.runtime, item.year ? String(item.year) : null].filter((fact): fact is string => Boolean(fact));
  const scores = ficha.imdbRating != null || ficha.rtScore != null || ficha.metascore != null;
  return (
    <div className="flex flex-col gap-6 pb-32 pt-24 sm:gap-8 sm:pb-2 sm:pt-40">
      <header className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold tracking-[0.14em] tabular-nums text-paper/70 [text-shadow:0_1px_8px_rgb(0_0_0/0.7)]">
          <span className="text-accent">{two(index + 1)}</span> / {two(count)}
        </span>
        <h2 className="font-serif text-[1.65rem] font-semibold leading-[1.04] text-paper [overflow-wrap:anywhere] [text-wrap:balance] sm:text-6xl">{item.name}</h2>
        {ficha.originalName ? <p className="font-serif italic text-fog sm:text-lg">{ficha.originalName}</p> : null}
        {facts.length ? (
          <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] leading-relaxed text-fog sm:text-sm">
            {facts.map((fact, i) => (
              <span key={fact} className="flex items-center gap-x-1.5 whitespace-nowrap">
                {fact}
                {i < facts.length - 1 ? <span aria-hidden className="text-white/25">·</span> : null}
              </span>
            ))}
          </p>
        ) : null}
        {scores ? (
          <div className="mt-1">
            <CriticsPill name={item.name} imdbRating={ficha.imdbRating} imdbHref={ficha.imdbHref} rtScore={ficha.rtScore} metascore={ficha.metascore} />
          </div>
        ) : null}
        <Donde item={item} />
      </header>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:gap-x-10 lg:gap-y-8">
        {ficha.overview ? (
          <section className="order-1 flex flex-col gap-2 lg:order-3 lg:col-span-2" data-part="ficha-sinopsis">
            <h3 className={sectionTitle}>De qué trata</h3>
            <p className="text-[15px] leading-relaxed text-[#c4cad0] sm:text-lg">{ficha.overview}</p>
          </section>
        ) : null}

        {ficha.awards ? (
          <section className="order-2 flex flex-col gap-1.5 rounded-2xl border border-[#f0c14a]/25 bg-[#f0c14a]/[0.07] p-4 lg:order-1" data-part="ficha-premios">
            <h3 className={cn(sectionTitle, "text-[#f6d77a]")}>Premios</h3>
            {ficha.awards.headline ? <p className="font-serif text-xl text-paper sm:text-2xl">{ficha.awards.headline}</p> : null}
            {ficha.awards.totals ? <p className="text-sm text-[#c4cad0]">{ficha.awards.totals}</p> : null}
          </section>
        ) : null}

        {ficha.people.length ? (
          <section className="order-4 flex min-w-0 flex-col gap-3 lg:col-span-2" data-part="ficha-reparto">
            <h3 className={sectionTitle}>Quién la hace</h3>
            <ul className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:gap-5">
              {ficha.people.map((person) => (
                <li key={`${person.role}-${person.id}`} className="w-[4.5rem] shrink-0 sm:w-24">
                  <Link href={buildPersonSearchHref({ personId: person.id, role: person.role, name: person.name })} className={cn("flex flex-col items-center gap-1.5 rounded-xl text-center", focusRing)}>
                    <PersonFaceCircle name={person.name} profilePath={person.profilePath} sizes="96px" className="size-14 bg-well sm:size-20" initialsClassName="text-sm" />
                    <span className="line-clamp-2 text-xs font-medium leading-tight text-paper">{person.name}</span>
                    {person.detail ? <span className={cn("line-clamp-2 text-[11px] leading-tight", person.crew ? "text-accent" : "text-fog")}>{person.detail}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {item.note ? (
          <section className="order-5 flex flex-col gap-1.5 rounded-2xl border border-[#8fd9cd]/25 bg-[#8fd9cd]/[0.07] p-4 lg:col-span-2" data-part="ficha-antes">
            <h3 className={cn(sectionTitle, "text-[#8fd9cd]")}>Antes de verla</h3>
            <p className="text-[15px] leading-relaxed text-paper sm:text-base">{item.note}</p>
          </section>
        ) : null}
      </div>
      {cta ? (
        // On wider screens the buttons follow the content and stick to the bottom once it is long.
        <div className="sticky bottom-0 z-10 -mt-4 hidden bg-gradient-to-t from-canvas from-60% to-transparent pt-6 pb-1 sm:block" data-part="filmia-fichas-cta-wide">
          {cta}
        </div>
      ) : null}
    </div>
  );
};

/** FIL-90 · where to watch it, right under the scores: small logos, a check on their own services. */
const Donde = ({ item }: { item: FilmiaListTitle }) => {
  const { platforms } = item.ficha;
  const rent = platforms.length > 0 && platforms.every((platform) => platform.rent);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2" data-part="ficha-donde">
      {rent ? <span className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">Renta o compra</span> : null}
      {platforms.length ? (
        <>
          <ul className="flex items-center gap-1.5">
            {platforms.map((platform) => (
              <li key={platform.name}>
                {platform.href ? (
                  <a
                    href={platform.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Ver ${item.name} en ${platform.name}${platform.rent ? " (renta o compra)" : ""}`}
                    className={cn("press-scale block rounded-lg", focusRing)}
                  >
                    <PlatformTile platform={platform} />
                  </a>
                ) : (
                  <PlatformTile platform={platform} />
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <span className="text-sm text-faint">{item.where?.label ?? "Aún no sabemos dónde verla en México."}</span>
      )}
    </div>
  );
};

const PlatformTile = ({ platform }: { platform: FilmiaListTitle["ficha"]["platforms"][number] }) => (
  <span className="relative block" title={platform.name}>
    {platform.logoUrl ? (
      <Image src={platform.logoUrl} alt="" width={32} height={32} unoptimized className="size-8 rounded-lg object-cover ring-1 ring-white/10" />
    ) : (
      <span className="grid size-8 place-items-center rounded-lg bg-well text-[9px] font-semibold text-paper ring-1 ring-white/10">{platform.name.slice(0, 3)}</span>
    )}
    {platform.mine && !platform.rent ? (
      <span aria-hidden className="absolute -right-1 -top-1 grid size-3.5 place-items-center rounded-full bg-[#3dd68c] text-[8px] font-bold text-ink ring-2 ring-canvas">
        ✓
      </span>
    ) : null}
  </span>
);
