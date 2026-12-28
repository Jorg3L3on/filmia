"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, type TouchEvent, type WheelEvent } from "react";
import { addFilmiaListToWatchlist, removeFilmiaTitleFromWatchlist, setFilmiaTitleSeen } from "@/app/listas/filmia/[slug]/actions";
import { BackButton } from "@/components/BackButton";
import { CriticsPill } from "@/components/CriticsPill";
import { FilmiaListMenuButton, FilmiaListMenuSheet } from "@/components/filmia-lists/detail/FilmiaListMenu";
import { PersonFaceCircle } from "@/components/ficha/PersonFace";
import { PosterImage } from "@/components/PosterImage";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { isOnMyPlatforms } from "@/lib/filmia-lists/ficha";
import type { FilmiaListTitle } from "@/lib/filmia-lists/read";
import { buildPersonSearchHref } from "@/lib/person-filmography";
import { previewFichaHref } from "@/lib/title-preview";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { buttonClass, focusRing } from "@/lib/ui";
import { fichaPillClass } from "./pill";

/**
 * The strip follows the finger (or the trackpad) like a normal scroll and, on release, glides to
 * the nearest film, further the faster the flick: a long swipe passes several films at once.
 */
const EASE = "duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0";
/** Wheel pixels per film (a mouse notch is ~100). */
const WHEEL_PX = 100;
/** The wheel settles on a film once it stops this long. */
const WHEEL_SETTLE_MS = 140;
/** How far a flick carries, in ms of its last speed. */
const FLICK_MS = 260;
/** Past this the touch is a drag, not a tap. */
const TAP_SLOP_PX = 8;

/** The folded bar's height on the phone, under the safe area. */
const BAR_PX = 56;

const two = (n: number) => String(n).padStart(2, "0");
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/**
 * Where a card sits in the strip, in card heights from the centre, and how big and bright it is.
 * Continuous in `d`, so a card can sit between two places while the strip is dragged.
 */
const placeOf = (d: number) => {
  const ad = Math.abs(d);
  const k = ad <= 1 ? ad : ad <= 2 ? 1 + 0.78 * (ad - 1) : 1.78 + (ad - 2);
  const scale = ad <= 1 ? 1 - 0.24 * ad : ad <= 2 ? 0.76 - 0.2 * (ad - 1) : 0.56;
  const opacity = ad <= 1 ? 1 - 0.45 * ad : ad <= 2 ? 0.55 - 0.33 * (ad - 1) : ad <= 3 ? 0.22 * (3 - ad) : 0;
  return { k: Math.sign(d) * k, scale, opacity };
};

type Props = {
  slug: string;
  items: FilmiaListTitle[];
  /** FIL-I87-3 · only for the admin: the editor of this list, shown as a last card in the strip. */
  editHref?: string | null;
  /** FIL-90 · they saved their services, so «En mis plataformas» can filter the strip. */
  hasPlatforms?: boolean;
  /** The list itself, for the folded bar and the «⋯» menu on the phone. */
  list?: { name: string; attribution: string; description: string | null; following: boolean };
};

/**
 * FIL-I87-2 · the «Fichas» view of a Filmia list (Jorge, 2026-12-18: only Filmia lists use it).
 * Left, a vertical strip of posters: the active one in the middle, its neighbours peeking above
 * and below, moved by wheel, swipe, ↑ ↓ or a tap on a neighbour. Right, that film's ficha: its
 * backdrop fixed on top, scores, synopsis, awards, «Antes de verla» (the list's note), where to
 * watch it and who made it. «Quiero verla» and «Ya la vi» stay at the bottom. A tap on the active
 * poster opens the full ficha.
 */
export const FilmiaFichas = ({ slug, items: all, editHref = null, hasPlatforms = false, list }: Props) => {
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
  const activeRef = useRef(0);
  const stripRef = useRef<HTMLDivElement | null>(null);
  // On the phone, once the list's title has gone up under the top, the header folds into one bar.
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    const title = document.querySelector<HTMLElement>('[data-part="filmia-list-header"] h1');
    if (!title) return;
    const observer = new IntersectionObserver(
      ([entry]) => setFolded(!entry.isIntersecting && entry.boundingClientRect.top < BAR_PX),
      { rootMargin: `-${BAR_PX}px 0px 0px 0px` },
    );
    observer.observe(title);
    return () => observer.disconnect();
  }, []);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const revealedAt = useRef(0);
  /**
   * The ficha scrolls inside the stage, so the page itself never moves: when the stage still runs
   * under the bottom bar, the first scroll in it (ficha or strip) brings the whole stage into view.
   */
  const reveal = () => {
    const stage = stageRef.current;
    if (!stage || performance.now() - revealedAt.current < 800) return;
    const margin = Number.parseFloat(getComputedStyle(stage).scrollMarginBottom) || 0;
    if (stage.getBoundingClientRect().bottom <= window.innerHeight - margin + 2) return;
    revealedAt.current = performance.now();
    stage.scrollIntoView({ block: "end", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const wheelTimer = useRef<number | null>(null);
  const gesture = useRef<{ startY: number; startDrag: number; lastY: number; lastT: number; v: number; moved: boolean; pitch: number } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => () => {
    if (wheelTimer.current != null) window.clearTimeout(wheelTimer.current);
  }, []);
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
      activeRef.current = target;
      setActive(target);
      setScrollY(0);
      focusAfterMove.current = focus;
    },
    [slots],
  );

  // The strip's live offset from `active`, in films, while a finger or the wheel moves it.
  const dragRef = useRef(0);
  const [drag, setDragState] = useState(0);
  const [dragging, setDragging] = useState(false);
  const setDrag = (value: number) => {
    const max = slots - 1 - activeRef.current;
    dragRef.current = clamp(value, -activeRef.current - 0.35, max + 0.35);
    setDragState(dragRef.current);
  };
  const settle = (pos: number) => {
    if (wheelTimer.current != null) window.clearTimeout(wheelTimer.current);
    wheelTimer.current = null;
    dragRef.current = 0;
    setDragState(0);
    setDragging(false);
    const target = clamp(Math.round(pos), 0, slots - 1);
    if (target !== activeRef.current) go(target);
  };
  /** One film's height in the strip, in px: the card (2:3) times the strip's step. */
  const pitch = () => {
    const node = stripRef.current;
    if (!node) return 200;
    const step = Number.parseFloat(getComputedStyle(node).getPropertyValue("--step")) || 1;
    return Math.max(60, node.getBoundingClientRect().width * 1.5 * step);
  };

  const onWheel = (event: WheelEvent) => {
    if (event.deltaY === 0) return;
    reveal();
    const px = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY;
    setDragging(true);
    setDrag(dragRef.current + px / WHEEL_PX);
    if (wheelTimer.current != null) window.clearTimeout(wheelTimer.current);
    wheelTimer.current = window.setTimeout(() => settle(activeRef.current + dragRef.current), WHEEL_SETTLE_MS);
  };
  const onTouchStart = (event: TouchEvent) => {
    const y = event.touches[0]?.clientY;
    if (event.touches.length !== 1 || y == null) return;
    if (wheelTimer.current != null) window.clearTimeout(wheelTimer.current);
    wheelTimer.current = null;
    gesture.current = { startY: y, startDrag: dragRef.current, lastY: y, lastT: event.timeStamp, v: 0, moved: false, pitch: pitch() };
    suppressClick.current = false;
  };
  const onTouchMove = (event: TouchEvent) => {
    const g = gesture.current;
    const y = event.touches[0]?.clientY;
    if (!g || y == null) return;
    if (!g.moved && Math.abs(y - g.startY) < TAP_SLOP_PX) return;
    if (!g.moved) {
      g.moved = true;
      reveal();
      setDragging(true);
    }
    const dt = Math.max(1, event.timeStamp - g.lastT);
    // Speed in films per ms, smoothed so one jittery frame does not decide the flick.
    g.v = 0.7 * ((g.lastY - y) / g.pitch / dt) + 0.3 * g.v;
    g.lastY = y;
    g.lastT = event.timeStamp;
    setDrag(g.startDrag - (y - g.startY) / g.pitch);
  };
  const onTouchEnd = (event: TouchEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || !g.moved) return;
    suppressClick.current = true;
    // A finger held still before lifting does not flick.
    const v = event.timeStamp - g.lastT > 80 ? 0 : g.v;
    settle(activeRef.current + dragRef.current + v * FLICK_MS);
  };
  // A drag that ends on a card is not a tap on it.
  const onClickCapture = (event: MouseEvent) => {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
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
      const result = await answerOr(() => work(), (error) => ({ ok: false as const, error }));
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
      const result = await answerOr(() => addFilmiaListToWatchlist(slug), (error) => ({ ok: false as const, error }));
      setBusy(null);
      if (!result.ok) return setMessage(result.error);
      setQueued((set) => new Set([...set, ...addable.map((item) => item.catalogId)]));
      setMessage(result.added === 1 ? "Sumamos 1 título a Quiero ver." : `Sumamos ${result.added} títulos a Quiero ver.`);
    });
  };
  const addable = all.some((item) => !seen.has(item.catalogId) && !queued.has(item.catalogId));
  const toggleMine = () => {
    setMineOnly((on) => !on);
    activeRef.current = 0;
    setActive(0);
    setScrollY(0);
  };
  // Where the strip stands, between two films while it is dragged.
  const pos = active + drag;
  // At the ends the strip slides so the first (last) film sits near the top (bottom), eased in as it gets there.
  const edge = slots <= 1 ? -1 : pos < 1 ? -clamp(1 - pos, 0, 1) : pos > slots - 2 ? clamp(pos - (slots - 2), 0, 1) : 0;
  // In card heights: up by --edge-top at the first film, down by --edge at the last.
  const edgeShift = edge < 0 ? `calc(${edge} * var(--edge-top))` : `calc(${edge} * var(--edge))`;
  const motion = dragging ? "transition-none" : cn("transition-[transform,opacity]", EASE);
  const glow = current ? tmdbPosterUrl(current.posterPath, "w185") : null;
  const seenCount = all.filter((item) => seen.has(item.catalogId)).length;
  const coverUrl = all[0] ? tmdbPosterUrl(all[0].posterPath, "w185") : null;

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
      {/* Phone: one light for the whole page, from the film in the middle; the header has none of its own. */}
      {glow ? (
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden sm:hidden" data-part="filmia-fichas-light">
          {/* eslint-disable-next-line @next/next/no-img-element -- a blurred colour wash, not content */}
          <img key={glow} src={glow} alt="" className="absolute -top-[8%] -left-[30%] h-[85%] w-[160%] max-w-none object-cover opacity-55 blur-[64px] saturate-[1.6] motion-safe:animate-[confirm-fade-in_700ms_ease-out]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(14_17_20/0.15),rgb(14_17_20/0.4)_30%,rgb(14_17_20/0.8)_62%,var(--canvas)_88%)]" />
        </div>
      ) : null}

      {list ? (
        <>
          {/* Phone: the header folded into one bar once its title has scrolled away. */}
          <div
            aria-hidden={!folded}
            inert={!folded}
            data-part="filmia-fichas-bar"
            className={cn(
              "fixed inset-x-0 top-0 z-40 border-b border-white/[0.08] bg-canvas/55 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none sm:hidden",
              folded ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-full opacity-0",
            )}
          >
            <div className="flex items-center gap-3 px-4" style={{ height: BAR_PX }}>
              <BackButton compact fallback={{ href: "/listas", label: "Listas" }} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="truncate font-serif text-[17px] leading-tight font-semibold text-paper">{list.name}</p>
                <p className="flex items-center gap-1.5 text-xs text-[#a3abb3] tabular-nums">
                  <span>
                    <span className="font-semibold text-accent">{two(Math.min(active, Math.max(0, count - 1)) + 1)}</span> / {two(count)}
                  </span>
                  <span aria-hidden className="size-[3px] rounded-full bg-white/30" />
                  <SeenRing value={all.length ? seenCount / all.length : 0} />
                  <span>{seenCount === 1 ? "1 vista" : `${seenCount} vistas`}</span>
                </p>
              </div>
              <FilmiaListMenuButton />
            </div>
          </div>
          <FilmiaListMenuSheet
            slug={slug}
            name={list.name}
            attribution={list.attribution}
            description={list.description}
            following={list.following}
            count={all.length}
            seen={seenCount}
            posterUrl={coverUrl}
            addable={addable}
            adding={busy === "all"}
            onAddAll={addAll}
          />
        </>
      ) : null}

      <div className="relative z-10 flex items-center gap-2" data-part="filmia-fichas-toolbar">
        {hasPlatforms ? (
          // FIL-90 · which films the strip shows: all of them, or the ones in their services.
          <div role="group" aria-label="Qué películas mostrar" className="flex min-w-0 flex-1 items-center gap-1.5">
            <button type="button" onClick={() => mineOnly && toggleMine()} aria-pressed={!mineOnly} className={chipClass(!mineOnly)}>
              Todas
              <span className={cn("tabular-nums", !mineOnly ? "text-ink/50" : "text-fog")}>{all.length}</span>
            </button>
            <button
              type="button"
              onClick={() => !mineOnly && toggleMine()}
              aria-pressed={mineOnly}
              aria-label={`Solo las que están en mis plataformas (${mineCount})`}
              data-part="filmia-fichas-mine"
              className={chipClass(mineOnly)}
            >
              <span className="truncate">En mis plataformas</span>
              <span className={cn("tabular-nums", mineOnly ? "text-ink/50" : "text-fog")}>{mineCount}</span>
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
            // On the phone it lives in «⋯» (FilmiaListMenu), with words.
            "press-scale shrink-0 items-center justify-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed",
            list ? "hidden h-10 sm:inline-flex" : "inline-flex h-10",
            focusRing,
            addable ? "border-accent/50 bg-white/[0.12] text-white hover:bg-accent/20" : "border-white/10 bg-white/[0.04] text-[#3dd68c]",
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
          <span>{addable ? "Todas a Quiero ver" : "Todas en Quiero ver"}</span>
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
        ref={stageRef}
        data-part="filmia-fichas-stage"
        className="relative isolate grid scroll-mb-24 sm:scroll-mb-6 h-[max(34rem,calc(100dvh-13rem-env(safe-area-inset-top)))] grid-cols-[5.75rem_minmax(0,1fr)] gap-3.5 overflow-clip [--edge-top:1.5] [--edge:0.86] [--step:0.98] sm:h-[max(40rem,calc(100dvh-11rem))] sm:grid-cols-[18.75rem_minmax(0,1fr)] sm:gap-10 sm:[--edge-top:0.08] sm:[--edge:0.08] sm:[--step:0.89]"
      >
        {/* The Inicio light, tinted by the active poster (wider screens; the phone's is the page's). */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden sm:block [mask-image:linear-gradient(to_bottom,transparent,#000_22%,#000_80%,transparent)]">
          {glow ? (
            // eslint-disable-next-line @next/next/no-img-element -- a blurred colour wash, not content
            <img key={glow} src={glow} alt="" className="absolute -left-1/4 top-[10%] h-4/5 w-3/4 object-cover opacity-30 blur-3xl saturate-150 [mask-image:radial-gradient(closest-side,#000_35%,transparent)]" />
          ) : null}
          <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_10%_0%,rgb(255_122_69/0.14),transparent_70%),radial-gradient(50%_40%_at_100%_100%,rgb(143_217_205/0.08),transparent_70%)]" />
        </div>

        {/* Strip */}
        <div className="relative">
        <div
          ref={stripRef}
          className="absolute inset-0 touch-none select-none [mask-image:linear-gradient(to_bottom,transparent,#000_14%,#000_86%,transparent)]"
          onWheel={onWheel}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
          onClickCapture={onClickCapture}
          onKeyDown={onKeyDown}
          data-part="filmia-fichas-strip"
        >
          <ol className="contents">
            {items.map((item, index) => {
              const d = index - active;
              const place = placeOf(index - pos);
              const href = item.ficha.tmdbId ? previewFichaHref(item.kind, item.ficha.tmdbId) : null;
              const style = {
                "--k": place.k,
                "--ed": edgeShift,
                transform: `translateY(calc(-50% + (var(--k) * var(--step) + var(--ed)) * 100%)) scale(${place.scale})`,
                opacity: place.opacity,
              } as CSSProperties;
              const card = cn(
                "absolute left-0 top-1/2 block aspect-[2/3] w-full overflow-hidden rounded-xl bg-well shadow-[0_24px_48px_-20px_rgb(0_0_0/0.9)] sm:rounded-2xl",
                motion,
                focusRing,
                d === 0 ? "z-10 ring-1 ring-white/15" : "z-0",
                Math.abs(d) > 2 && "pointer-events-none",
              );
              const inner = (
                <>
                  <span className={cn("absolute inset-0 block", dragging ? "transition-none" : cn("transition-transform", EASE))} style={{ transform: `translateY(${clamp(index - pos, -2, 2) * -6}%) scale(1.14)` }}>
                    <PosterImage name={item.name} posterPath={item.posterPath} sizes="(max-width: 640px) 112px, 300px" tmdbSize="w500" ratio="fill" className="h-full rounded-none" priority={Math.abs(d) <= 1} />
                  </span>
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-paper backdrop-blur sm:left-3 sm:top-3 sm:px-2 sm:text-xs">{two(index + 1)}</span>
                  {seen.has(item.catalogId) ? (
                    <span role="img" aria-label="Vista" className="absolute right-1.5 top-1.5 grid size-[18px] place-items-center rounded-full bg-[#3dd68c] text-ink shadow-[0_0_0_2px_rgb(14_17_20/0.7)] sm:right-3 sm:top-3 sm:size-6">
                      <svg aria-hidden width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                  ) : null}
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
                  const place = placeOf(count - pos);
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
                        "absolute left-0 top-1/2 flex aspect-[2/3] w-full flex-col items-center justify-center gap-3 rounded-xl border-[1.5px] border-dashed px-2 text-center sm:rounded-2xl",
                        motion,
                        focusRing,
                        d === 0 ? "border-white/70 bg-white/[0.14]" : "border-white/25 bg-well/60",
                      )}
                      style={
                        {
                          "--k": place.k,
                          "--ed": edgeShift,
                          transform: `translateY(calc(-50% + (var(--k) * var(--step) + var(--ed)) * 100%)) scale(${place.scale})`,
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
              className={cn("absolute inset-x-0 top-0 block rounded-full bg-accent", dragging ? "transition-none" : cn("transition-transform", EASE))}
              style={{ height: `${100 / Math.max(1, count)}%`, transform: `translateY(${clamp(pos, 0, Math.max(0, count - 1)) * 100}%)` }}
            />
          </span>
        </div>

        {/* Ficha */}
        <div className="relative min-w-0" data-part="filmia-fichas-panel">
          {/* The backdrop stays put while the ficha scrolls and fades out: soft edges, no box left behind. */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-52 overflow-hidden [mask-image:linear-gradient(to_bottom,#000_40%,transparent),linear-gradient(to_right,transparent,#000_22%,#000_80%,transparent)] [mask-composite:intersect] [-webkit-mask-composite:source-in] sm:h-80" style={{ opacity: Math.max(0, 1 - scrollY / 200) }}>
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
                onScroll={
                  d === 0
                    ? (event) => {
                        setScrollY(event.currentTarget.scrollTop);
                        if (event.currentTarget.scrollTop > 0) reveal();
                      }
                    : undefined
                }
                className={cn(
                  "absolute inset-0 touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-width:none] [mask-image:linear-gradient(to_bottom,transparent,#000_1.75rem)] transition-[transform,opacity]",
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

const chipClass = (on: boolean) =>
  cn(
    "inline-flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-[var(--duration-hover)]",
    focusRing,
    on ? "bg-paper text-ink shadow-[0_4px_14px_-6px_rgb(0_0_0/0.6)]" : "border border-white/[0.14] bg-black/25 text-[#d5dade] backdrop-blur-md hover:text-paper",
  );

const SeenRing = ({ value }: { value: number }) => {
  const c = 2 * Math.PI * 7;
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 18 18" className="-rotate-90">
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <circle cx="9" cy="9" r="7" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
    </svg>
  );
};

const sectionTitle = "text-[11px] font-semibold tracking-[0.12em] text-fog uppercase";

/** One film's ficha. Only the active film and its neighbours are drawn. */
const Ficha = ({ item, index, count, cta }: { item: FilmiaListTitle; index: number; count: number; cta: ReactNode }) => {
  const { ficha } = item;
  const facts = [...ficha.genres, ficha.runtime, item.year ? String(item.year) : null].filter((fact): fact is string => Boolean(fact));
  const scores = ficha.imdbRating != null || ficha.rtScore != null || ficha.metascore != null;
  return (
    <div className="flex flex-col gap-6 px-3.5 pb-32 pt-24 sm:gap-8 sm:px-6 sm:pb-2 sm:pt-40">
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
