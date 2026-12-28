"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { placeAt, slotLength } from "@/components/inicio/MarquesinaRail";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import type { PideTitle } from "@/lib/pide/engine";
import { usePrefersReducedMotion } from "@/lib/motion";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

/**
 * Para ti's deck (FIL-128): Inicio's fan (same card, same geometry, same styles), with what Para
 * ti needs on top. It does not go round: it ends on a closing card. Cards join while Claude is
 * still answering and leave when the person decides on one, and the card in the middle stays in
 * the middle through both. A long press on a poster is «Esta noche».
 */

export type DeckSlide =
  | { id: string; type: "title"; title: PideTitle; outside: string | null; found?: string | null }
  | { id: string; type: "ghost" }
  | { id: string; type: "panel"; label: string; node: ReactNode };

type Props = {
  slides: DeckSlide[];
  /** The slide in the middle. One that is not in `slides` leaves the deck where it is. */
  activeId: string | null;
  onActive: (id: string) => void;
  onHold?: (title: PideTitle) => void;
  /** Changes when the deck shows another conversation: the cards are dealt again. */
  deckKey: string;
};

const subscribeNothing = () => () => {};
const HOLD_MS = 520;
const HOLD_SLOP = 10;
const DOTS_MAX = 12;

const Plataformas = ({ title, outside }: { title: PideTitle; outside: string | null }) =>
  title.platforms.length === 0 && !outside ? null : (
    <span className={cn("inicio-slot-plats", outside && "pt-fuera")} aria-hidden="true">
      {outside ? <span className="pt-fuera-pill">{outside}</span> : null}
      {title.platforms.slice(0, 2).map((platform) => (
        <PlatformLogo key={platform} platform={platform} size={22} className="inicio-slot-plat" />
      ))}
      {title.platforms.length > 2 ? <span className="inicio-slot-plat is-more">+{title.platforms.length - 2}</span> : null}
    </span>
  );

const titleLabel = (title: PideTitle, isCenter: boolean, found: string | null) =>
  `${found ? `${found}: ` : ""}${title.name}${title.year ? ` (${title.year})` : ""}. ${title.where.label}${title.platforms.length > 1 ? `, también en ${title.platforms.slice(1).map((platform) => PLATFORM_SERVICE_LABEL[platform]).join(", ")}` : ""}${
    title.imdbRating != null ? `. IMDb ${title.imdbRating.toFixed(1)}` : ""
  }. ${isCenter ? "Abrir la ficha" : "Traer al centro"}`;

export const ParaTiDeck = ({ slides, activeId, onActive, onHold, deckKey }: Props) => {
  const reduce = usePrefersReducedMotion();
  const railRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLElement | null)[]>([]);
  const touching = useRef(false);
  const settleTimer = useRef<number | null>(null);
  const focusAfterSettle = useRef(false);
  /** The card in the middle, as last drawn: where the deck stays when its size changes. */
  const at = useRef(0);
  /** From the first move until the deck rests (FIL-160). */
  const moving = useRef(false);
  /** Where a tap, an arrow or an order is taking the deck; the person's own hand cancels it. */
  const aim = useRef<number | null>(null);
  /** The id this deck last said is in the middle: a change that is not ours is an order to go there. */
  const reported = useRef<string | null>(activeId);
  const lastIds = useRef("");
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);
  // False on the server and while hydrating, true after: the scroll takes over from the picture.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const count = slides.length;
  const wanted = slides.findIndex((slide) => slide.id === activeId);
  const [center, setCenter] = useState(Math.max(0, wanted));
  const ids = useMemo(() => `${deckKey}:${slides.map((slide) => slide.id).join("|")}`, [deckKey, slides]);
  const home = Math.max(0, wanted);

  // The server's picture: the row at rest on the wanted card. The scroll takes over after hydration.
  const resting = useMemo(
    () =>
      slides.map((_, slot) => {
        const { zIndex, ...body } = placeAt(slot - home, false);
        return { slot: { zIndex } as CSSProperties, body: body as CSSProperties };
      }),
    [slides, home],
  );

  /** One card's width, with its fractions: rounded, the error would add up card after card. */
  const step = useCallback(() => (slotRefs.current[0] ? Number.parseFloat(getComputedStyle(slotRefs.current[0]).width) || 0 : 0), []);
  /** The scroll that puts `slot` in the middle of the row, measured, so padding never skews it. */
  const scrollFor = useCallback(
    (slot: number) => {
      const first = slotRefs.current[0];
      const rail = railRef.current;
      return first && rail ? first.offsetLeft + (slot + 0.5) * step() - rail.clientWidth / 2 : 0;
    },
    [step],
  );

  /**
   * The cards are sized from the height the words under them leave, and a two-line title leaves
   * less (FIL-160). While the deck moves its size is held, so the count of cards passed is right;
   * at rest it takes its new size with the same card in the middle.
   */
  const holdSize = useCallback(() => {
    if (moving.current) return;
    moving.current = true;
    const width = step();
    if (width > 0) railRef.current?.parentElement?.style.setProperty("--slot", `${width}px`);
  }, [step]);
  const recenter = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const left = scrollFor(at.current);
    if (Math.abs(rail.scrollLeft - left) > 1) rail.scrollLeft = left;
  }, [scrollFor]);

  const paint = useCallback(() => {
    const rail = railRef.current;
    const first = slotRefs.current[0];
    const width = step();
    if (!rail || !first || width === 0) return null;
    const pos = (rail.scrollLeft + rail.clientWidth / 2 - first.offsetLeft) / width - 0.5;
    slotRefs.current.forEach((element, slot) => {
      if (!element) return;
      const place = placeAt(slot - pos, reduce);
      const body = element.firstElementChild as HTMLElement | null;
      element.style.zIndex = place.zIndex;
      // A side card's platforms float on its outer corner, clear of the middle card.
      element.dataset.side = slot - pos < -0.5 ? "left" : "right";
      if (body) {
        body.style.transform = place.transform;
        body.style.opacity = place.opacity;
        body.style.filter = place.filter;
      }
    });
    const nearest = Math.max(0, Math.min(count - 1, Math.round(pos)));
    at.current = nearest;
    setCenter((current) => (current === nearest ? current : nearest));
    return nearest;
  }, [step, reduce, count]);

  const report = useCallback(
    (slot: number) => {
      const id = slides[slot]?.id;
      if (id && id !== reported.current) {
        reported.current = id;
        onActive(id);
      }
    },
    [slides, onActive],
  );

  const settle = useCallback(() => {
    let nearest = paint();
    if (nearest == null) return;
    if (!touching.current && moving.current) {
      nearest = at.current = Math.min(aim.current ?? nearest, count - 1);
      aim.current = null;
      moving.current = false;
      railRef.current?.parentElement?.style.removeProperty("--slot");
      recenter();
      paint();
    }
    report(nearest);
    if (focusAfterSettle.current) {
      focusAfterSettle.current = false;
      (slotRefs.current[nearest]?.querySelector<HTMLElement>("[data-deck-focus]") ?? slotRefs.current[nearest])?.focus({ preventScroll: true });
    }
  }, [paint, recenter, report, count]);

  const scheduleSettle = useCallback(() => {
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null;
      if (!touching.current) settle();
    }, 140);
  }, [settle]);

  const glide = useCallback(
    (slot: number) => {
      holdSize();
      aim.current = slot;
      railRef.current?.scrollTo({ left: scrollFor(slot), behavior: reduce ? "auto" : "smooth" });
      // Already there, no scroll will say it ended.
      scheduleSettle();
    },
    [holdSize, scrollFor, reduce, scheduleSettle],
  );

  // The deck changed (a card joined or left, another conversation) or someone else chose the card:
  // put the wanted one in the middle. Without an order, the card that was there stays there.
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!mounted || !rail || count === 0) return;
    const listChanged = lastIds.current !== ids;
    const ordered = activeId !== reported.current;
    if (!listChanged && !ordered) return;
    const first = lastIds.current === "";
    const sameDeck = lastIds.current.split(":")[0] === deckKey;
    lastIds.current = ids;
    slotRefs.current.length = count;
    // A card that left: the next one takes its place, where the deck already is.
    const target = wanted >= 0 ? wanted : Math.min(center, count - 1);
    reported.current = slides[target]!.id;
    if (wanted < 0) onActive(slides[target]!.id);
    if (!first && sameDeck && !listChanged && !reduce) glide(target);
    else {
      aim.current = null;
      rail.scrollLeft = scrollFor(target);
    }
    paint();
    // `center`, `slides` and `onActive` are read as they are now: only a new list or a new order runs this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, ids, activeId, paint]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const down = () => {
      touching.current = true;
      aim.current = null;
    };
    const wheel = () => {
      aim.current = null;
    };
    const up = () => {
      touching.current = false;
      scheduleSettle();
    };
    // Turning the phone, or words that take another line, change the cards' size at rest.
    const observer = new ResizeObserver(() => {
      if (moving.current || touching.current) return;
      recenter();
      paint();
    });
    observer.observe(rail);
    if (rail.firstElementChild) observer.observe(rail.firstElementChild);
    rail.addEventListener("touchstart", down, { passive: true });
    rail.addEventListener("touchend", up, { passive: true });
    rail.addEventListener("touchcancel", up, { passive: true });
    rail.addEventListener("scrollend", settle);
    // A card that joined mid-move took the pending rest with it.
    if (moving.current) scheduleSettle();
    rail.addEventListener("wheel", wheel, { passive: true });
    return () => {
      rail.removeEventListener("touchstart", down);
      rail.removeEventListener("touchend", up);
      rail.removeEventListener("touchcancel", up);
      rail.removeEventListener("scrollend", settle);
      rail.removeEventListener("wheel", wheel);
      observer.disconnect();
      if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    };
  }, [paint, recenter, settle, scheduleSettle]);

  const goTo = (slot: number) => {
    if (slot < 0 || slot >= count) return;
    glide(slot);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const to = event.key === "ArrowRight" ? center + 1 : event.key === "ArrowLeft" ? center - 1 : event.key === "Home" ? 0 : event.key === "End" ? count - 1 : null;
    if (to == null) return;
    // Arrows inside a closing card's buttons still move the deck; text fields never live here.
    event.preventDefault();
    focusAfterSettle.current = true;
    goTo(to);
  };

  const endHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };

  const startHold = (event: PointerEvent<HTMLElement>, title: PideTitle, slot: number) => {
    held.current = false;
    if (!onHold || slot !== center || (event.pointerType === "mouse" && event.button !== 0)) return;
    endHold();
    hold.current = {
      x: event.clientX,
      y: event.clientY,
      timer: window.setTimeout(() => {
        hold.current = null;
        held.current = true;
        onHold(title);
      }, HOLD_MS),
    };
  };

  const moveHold = (event: PointerEvent<HTMLElement>) => {
    if (hold.current && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > HOLD_SLOP) endHold();
  };

  const onSlotClick = (event: MouseEvent<HTMLElement>, slot: number) => {
    if (held.current) {
      // The long press already did its thing: the tap that ends it opens nothing.
      held.current = false;
      event.preventDefault();
      return;
    }
    if (slot === center) return;
    event.preventDefault();
    goTo(slot);
  };

  if (count === 0) return null;

  const shown = mounted ? Math.min(center, count - 1) : home;

  return (
    <div className="inicio-deck is-rail pt-deck" data-para-ti="mazo">
      <div
        ref={railRef}
        className="inicio-rail"
        role="group"
        aria-roledescription="carrusel"
        aria-label="Lo que Claude te propone. Usa las flechas para pasar de carta; Inicio y Fin van a la primera y a la última."
        onScroll={() => {
          endHold();
          holdSize();
          // The card under the middle names itself at once, as on Inicio.
          const nearest = paint();
          if (nearest != null) report(nearest);
          scheduleSettle();
        }}
        onKeyDown={onKeyDown}
      >
        <div className="inicio-rail-track" style={mounted || home === 0 ? undefined : { transform: `translateX(${slotLength(-home)})` }}>
          {slides.map((slide, slot) => {
            const isCenter = slot === shown;
            const common = {
              className: cn("inicio-slot", isCenter && "is-center", slide.type !== "title" && "pt-slot-extra", focusRing),
              style: resting[slot]?.slot,
              "data-side": slot < home ? "left" : "right",
              "data-para-ti": slide.type === "title" ? "carta" : slide.type,
            } as const;
            const setRef = (element: HTMLElement | null) => {
              slotRefs.current[slot] = element;
            };
            if (slide.type === "title") {
              const { title } = slide;
              return (
                <Link
                  key={`${deckKey}-${slide.id}`}
                  ref={setRef}
                  href={previewFichaHref(title.kind, title.tmdbId)}
                  {...common}
                  aria-label={titleLabel(title, isCenter, slide.found ?? null)}
                  aria-current={isCenter ? "true" : undefined}
                  draggable={false}
                  onClick={(event) => onSlotClick(event, slot)}
                  onFocus={() => {
                    if (slot !== center) goTo(slot);
                  }}
                  onPointerDown={(event) => startHold(event, title, slot)}
                  onPointerMove={moveHold}
                  onPointerUp={endHold}
                  onPointerCancel={endHold}
                  onPointerLeave={endHold}
                  onContextMenu={(event) => {
                    // A touch long press is ours («Esta noche»), not the browser's menu.
                    if (held.current || hold.current) event.preventDefault();
                  }}
                  data-key={title.key}
                >
                  <span className="inicio-slot-body" style={resting[slot]?.body}>
                    <span className="inicio-slot-float">
                      <span className={cn("inicio-slot-face pt-face", slide.outside && "is-fuera")}>
                        <PosterImage name={title.name} posterPath={title.posterPath} ratio="fill" sizes="(max-width: 640px) 66vw, 260px" priority={slot === home} tmdbSize="w500" />
                      </span>
                      <Plataformas title={title} outside={slide.outside} />
                      {slide.found ? (
                        <span className="pt-hallada-pill" aria-hidden="true">
                          {slide.found}
                        </span>
                      ) : null}
                      {title.imdbRating != null ? (
                        <span className="inicio-slot-imdb" aria-hidden="true">
                          <span className="inicio-slot-imdb-star">★</span>
                          {title.imdbRating.toFixed(1)}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              );
            }
            if (slide.type === "ghost") {
              return (
                <div key={`${deckKey}-${slide.id}`} ref={setRef} {...common} aria-hidden="true" onClick={(event) => onSlotClick(event, slot)}>
                  <div className="inicio-slot-body" style={resting[slot]?.body}>
                    <div className="inicio-slot-float">
                      <div className="pt-fantasma">
                        <span className="pt-fantasma-luz" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            }
            return (
              <div
                key={`${deckKey}-${slide.id}`}
                ref={setRef}
                {...common}
                role="group"
                aria-label={slide.label}
                onClick={(event) => {
                  if (slot !== center) onSlotClick(event, slot);
                }}
              >
                <div className="inicio-slot-body" style={resting[slot]?.body}>
                  <div className="inicio-slot-float is-quieta">
                    <div className="pt-panel" inert={!isCenter}>
                      {slide.node}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {count > 1 && count <= DOTS_MAX ? (
        <div className="inicio-rail-dots" aria-hidden="true">
          {slides.map((slide, index) => (
            <span key={slide.id} className={cn("inicio-rail-dot", index === shown && "is-on", slide.type !== "title" && "pt-dot-extra")} />
          ))}
        </div>
      ) : count > DOTS_MAX ? (
        <p className="pt-cuenta" aria-hidden="true">
          {shown + 1} <span>de</span> {count}
        </p>
      ) : null}
    </div>
  );
};
