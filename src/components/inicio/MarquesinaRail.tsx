"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { platformList, type MarquesinaSlide } from "@/lib/inicio/marquesina";
import { usePrefersReducedMotion } from "@/lib/motion";
import { focusRing } from "@/lib/ui";

/**
 * Inicio's small deck you can swipe (FIL-I86-1): the same cards the marquee showed, in a row
 * that snaps one card at a time and goes round. The card in the middle lights the page and
 * names itself in the line under «Qué ver»; tapping it opens Qué ver on that card.
 */

type Shared = { cards: MarquesinaSlide[]; count: number; active: number; setActive: (index: number) => void };

const MarquesinaContext = createContext<Shared | null>(null);

const NO_CARDS: MarquesinaSlide[] = [];
const subscribeNothing = () => () => {};

/** Holds which card is in the middle, for the row and the line under the title. */
export const MarquesinaVivo = ({ cards, count, children }: { cards: MarquesinaSlide[]; count: number; children: ReactNode }) => {
  const [active, setActive] = useState(0);
  const value = useMemo(() => ({ cards, count, active, setActive }), [cards, count, active]);
  return <MarquesinaContext.Provider value={value}>{children}</MarquesinaContext.Provider>;
};

/** The card left in the middle, for the way back from its ficha (01-8). Per tab, like the back button's own memory. */
const LAST_CARD_KEY = "filmia.inicio-carta";
const readLastCard = () => {
  try {
    return window.sessionStorage.getItem(LAST_CARD_KEY);
  } catch {
    return null;
  }
};
const writeLastCard = (id: string | undefined) => {
  if (!id) return;
  try {
    window.sessionStorage.setItem(LAST_CARD_KEY, id);
  } catch {
    // Private mode: the deck just opens on its first card.
  }
};

/** Long names step down a size, so almost every title fits on one line. */
const nameSize = (name: string) => (name.length <= 16 ? "text-[32px]" : name.length <= 28 ? "text-[26px]" : "text-[22px]");

/**
 * Under the deck, the card in the middle: its genres, small, over its name in the serif (its
 * platforms and IMDb score float on the poster). After a swipe both rise in again.
 */
export const MarquesinaLinea = ({ fallback }: { fallback: string }) => {
  const shared = useContext(MarquesinaContext);
  const card = shared?.cards[shared.active];
  const name = card ? card.name : fallback;
  const genre = card?.genre ?? null;
  return (
    <div key={name} className="flex flex-col items-center gap-1.5 text-center motion-safe:animate-[fade-up_320ms_var(--ease-out)]" data-inicio="linea">
      {/* One line for the genres and two for the name, always: a swipe never moves what is below (01-12). */}
      <p className="h-5 max-w-full truncate text-sm font-medium leading-5 text-paper/75" data-inicio="genero">
        {genre}
      </p>
      <div className="flex min-h-[3.75rem] items-start">
        <p
          className={cn(
            "line-clamp-2 max-w-[18ch] pb-[0.18em] text-balance font-serif font-semibold leading-[1.05] tracking-[-0.025em] text-paper [overflow-wrap:anywhere] [text-shadow:0_2px_18px_rgb(0_0_0/0.55)]",
            nameSize(name),
          )}
        >
          {name}
        </p>
      </div>
    </div>
  );
};

/**
 * The fan, in card widths (CSS `--slot`, the row's step): the middle card 1.214×, the far ones
 * 0.768×. Drawn first with 7rem cards; the CSS now sizes the card to the screen.
 */
export const CENTER_SCALE = 8.5 / 7;
const FAR_SCALE = 5.375 / 7;
export const slotLength = (cards: number) => `calc(var(--slot) * ${cards.toFixed(4)})`;

/** Where a card sits `distance` cards from the middle: the fan of the old marquee, in between too. Para ti's deck fans the same way (FIL-128). */
export const placeAt = (distance: number, reduce: boolean) => {
  const side = Math.sign(distance);
  const near = Math.min(Math.abs(distance), 1);
  const far = Math.max(0, Math.min(Math.abs(distance), 2) - 1);
  const past = Math.max(0, Math.min(Math.abs(distance) - 2, 0.5)) / 0.5;
  const scale = CENTER_SCALE - (CENTER_SCALE - 1) * near - (1 - FAR_SCALE) * far;
  const rotate = reduce ? 0 : side * (5 * near + 4 * far);
  const y = (1.625 * near + 1.125 * far) / 7;
  const x = (-side * 1.44 * far) / 7;
  const opacity = (1 - 0.5 * far) * (1 - past);
  const brightness = 1 - 0.18 * near - 0.12 * far;
  return {
    transform: `translate(${slotLength(x)}, ${slotLength(y)}) rotate(${rotate.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
    opacity: opacity.toFixed(3),
    filter: `brightness(${brightness.toFixed(3)})`,
    zIndex: String(10 - Math.round(Math.min(Math.abs(distance), 3) * 2)),
  };
};

const cardHref = (card: MarquesinaSlide) => `/titulos/${card.id}`;

/** Where it streams, floating on the corner: two logos and «+n»; a side card keeps the first. */
const Plataformas = ({ platforms }: { platforms: MarquesinaSlide["platforms"] }) =>
  platforms.length === 0 ? null : (
    <span className="inicio-slot-plats" aria-hidden="true">
      {platforms.slice(0, 2).map((platform) => (
        <PlatformLogo key={platform} platform={platform} size={22} className="inicio-slot-plat" />
      ))}
      {platforms.length > 2 ? <span className="inicio-slot-plat is-more">+{platforms.length - 2}</span> : null}
    </span>
  );

export const MarquesinaRail = () => {
  const shared = useContext(MarquesinaContext);
  const cards = shared?.cards ?? NO_CARDS;
  const setActive = shared?.setActive;
  const count = cards.length;
  // Round only with company: one card has nowhere to go.
  const copies = count > 1 ? 3 : 1;
  const home = count > 1 ? count : 0;
  const reduce = usePrefersReducedMotion();
  const railRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const touching = useRef(false);
  const settleTimer = useRef<number | null>(null);
  const focusAfterSettle = useRef(false);
  /** The cards as of the last render, for the opening scroll: it must not run again when the deck refreshes. */
  const cardsRef = useRef(cards);
  // False on the server and while hydrating, true after: the scroll takes over from the picture.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [center, setCenter] = useState(home);

  const slides = useMemo(
    () => Array.from({ length: count * copies }, (_, slot) => ({ card: cards[slot % count], slot, real: Math.floor(slot / count) === (copies === 3 ? 1 : 0) })),
    [cards, count, copies],
  );
  // The server's picture: the row at rest on its first card. The scroll takes over after hydration.
  // The tilt lives on the card's body: the snap reads the outer box, which must stay upright.
  const resting = useMemo(
    () =>
      slides.map(({ slot }) => {
        const { zIndex, ...body } = placeAt(slot - home, false);
        return { slot: { zIndex } as CSSProperties, body: body as CSSProperties };
      }),
    [slides, home],
  );

  const step = () => slotRefs.current[0]?.offsetWidth ?? 0;
  /** The scroll that puts `slot` in the middle of the row, measured, so padding never skews it. */
  const scrollFor = (slot: number) => {
    const first = slotRefs.current[0];
    const rail = railRef.current;
    return first && rail ? first.offsetLeft + (slot + 0.5) * first.offsetWidth - rail.clientWidth / 2 : 0;
  };

  const paint = useCallback(() => {
    const rail = railRef.current;
    const first = slotRefs.current[0];
    const width = first?.offsetWidth ?? 0;
    if (!rail || !first || width === 0) {
      return;
    }
    const pos = (rail.scrollLeft + rail.clientWidth / 2 - first.offsetLeft) / width - 0.5;
    slotRefs.current.forEach((element, slot) => {
      if (!element) {
        return;
      }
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
    const nearest = Math.max(0, Math.min(slides.length - 1, Math.round(pos)));
    setCenter((current) => (current === nearest ? current : nearest));
  }, [reduce, slides.length]);

  // Back to the middle copy once the row is still, so it never runs out on either side.
  const recenter = useCallback(() => {
    const rail = railRef.current;
    const width = step();
    if (!rail || width === 0) {
      return;
    }
    const slotNow = () => Math.round((rail.scrollLeft - scrollFor(0)) / width);
    if (copies === 3) {
      const slot = slotNow();
      if (slot < count) {
        rail.scrollLeft += count * width;
      } else if (slot >= 2 * count) {
        rail.scrollLeft -= count * width;
      }
    }
    paint();
    writeLastCard(cards[((slotNow() % count) + count) % count]?.id);
    if (focusAfterSettle.current) {
      focusAfterSettle.current = false;
      slotRefs.current[slotNow()]?.focus({ preventScroll: true });
    }
  }, [cards, copies, count, paint]);

  const scheduleSettle = useCallback(() => {
    if (settleTimer.current !== null) {
      window.clearTimeout(settleTimer.current);
    }
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null;
      if (!touching.current) {
        recenter();
      }
    }, 140);
  }, [recenter]);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!mounted || !rail) {
      return;
    }
    // Back from a ficha the deck opens on the card it was opened from; a new visit, on its first one.
    const last = readLastCard();
    const at = cardsRef.current.findIndex((card) => card.id === last);
    rail.scrollLeft = scrollFor(home + Math.max(at, 0));
    paint();
  }, [mounted, home, paint]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) {
      return;
    }
    const down = () => {
      touching.current = true;
    };
    const up = () => {
      touching.current = false;
      scheduleSettle();
    };
    const resize = () => {
      rail.scrollLeft = scrollFor(Math.round((rail.scrollLeft - scrollFor(0)) / Math.max(step(), 1)));
      paint();
    };
    rail.addEventListener("touchstart", down, { passive: true });
    rail.addEventListener("touchend", up, { passive: true });
    rail.addEventListener("touchcancel", up, { passive: true });
    rail.addEventListener("scrollend", recenter);
    window.addEventListener("resize", resize);
    return () => {
      rail.removeEventListener("touchstart", down);
      rail.removeEventListener("touchend", up);
      rail.removeEventListener("touchcancel", up);
      rail.removeEventListener("scrollend", recenter);
      window.removeEventListener("resize", resize);
      if (settleTimer.current !== null) {
        window.clearTimeout(settleTimer.current);
      }
    };
  }, [paint, recenter, scheduleSettle]);

  const realIndex = count > 0 ? center % count : 0;
  const lit = cards[realIndex];

  // Before the paint: coming back to another card, the name under the deck is already its own.
  useLayoutEffect(() => {
    setActive?.(realIndex);
  }, [realIndex, setActive]);

  // The middle card lights the page; one without its own light takes a neutral one.
  useEffect(() => {
    const section = railRef.current?.closest<HTMLElement>(".inicio-marquesina");
    if (!mounted || !section || !lit) {
      return;
    }
    section.style.setProperty("--inicio-glow", lit.posterAmbient ?? "150 160 172");
  }, [lit, mounted]);

  const goTo = (slot: number) => {
    railRef.current?.scrollTo({ left: scrollFor(slot), behavior: reduce ? "auto" : "smooth" });
  };

  const onSlotClick = (event: MouseEvent<HTMLAnchorElement>, slot: number) => {
    if (slot === center) {
      writeLastCard(cards[slot % count]?.id);
      return;
    }
    event.preventDefault();
    goTo(slot);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    event.preventDefault();
    focusAfterSettle.current = true;
    goTo(center + (event.key === "ArrowRight" ? 1 : -1));
  };

  if (count === 0) {
    return null;
  }

  return (
    <div className="inicio-deck is-rail">
      <div
        ref={railRef}
        className="inicio-rail"
        role="group"
        aria-roledescription="carrusel"
        aria-label="Tu mazo de hoy. Usa las flechas para pasar de carta."
        onScroll={() => {
          paint();
          scheduleSettle();
        }}
        onKeyDown={onKeyDown}
      >
        <div className="inicio-rail-track" style={mounted || home === 0 ? undefined : { transform: `translateX(${slotLength(-home)})` }}>
          {slides.map(({ card, slot, real }) => {
            const isCenter = mounted ? slot === center : slot === home;
            const where = card.platforms.length > 0 ? `, en ${platformList(card.platforms)}` : "";
            return (
              <Link
                key={`${slot}-${card.id}`}
                ref={(element) => {
                  slotRefs.current[slot] = element;
                }}
                href={cardHref(card)}
                className={cn("inicio-slot", isCenter && "is-center", focusRing)}
                style={resting[slot].slot}
                aria-hidden={real ? undefined : true}
                tabIndex={real ? undefined : -1}
                aria-label={`${card.name}${where}${card.imdbRating != null ? `, IMDb ${card.imdbRating.toFixed(1)}` : ""}. ${isCenter ? "Abrir la ficha" : "Traer al centro"}`}
                aria-current={real && isCenter ? "true" : undefined}
                onClick={(event) => onSlotClick(event, slot)}
                onFocus={() => {
                  if (real && slot !== center) {
                    goTo(slot);
                  }
                }}
                data-inicio="carta"
                data-side={slot < home ? "left" : "right"}
              >
                <span className="inicio-slot-body" style={resting[slot].body}>
                  <span className="inicio-slot-float">
                    <span className="inicio-slot-face">
                      <PosterImage name={card.name} posterPath={card.posterPath} ratio="fill" sizes="(max-width: 640px) 66vw, 260px" priority={slot === home} tmdbSize="w500" />
                    </span>
                    <Plataformas platforms={card.platforms} />
                    {card.imdbRating != null ? (
                      <span className="inicio-slot-imdb" aria-hidden="true">
                        <span className="inicio-slot-imdb-star">★</span>
                        {card.imdbRating.toFixed(1)}
                      </span>
                    ) : null}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>
      {count > 1 ? (
        <div className="inicio-rail-dots" aria-hidden="true">
          {cards.map((card, index) => (
            <span key={card.id} className={cn("inicio-rail-dot", index === realIndex && "is-on")} />
          ))}
        </div>
      ) : null}
    </div>
  );
};
