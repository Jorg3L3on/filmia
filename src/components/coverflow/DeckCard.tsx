"use client";

import Link from "next/link";
import { memo, useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { MarkSeenEye } from "@/components/MarkSeenEye";
import { TicketStub } from "@/components/tonight/TicketStub";
import { ClosingCardContent } from "@/components/tonight/TonightClosingCard";
import { deckShowsStub, stubToastsItsOwnError } from "@/components/coverflow/deck-stub";
import { useTonight } from "@/components/tonight/TonightContext";
import { flyPosterToProfile } from "@/lib/fly-to-nav";
import { useLongPress } from "@/lib/motion";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { PersonAvatar } from "@/components/lists/PersonAvatar";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { SharedPoster } from "@/components/SharedPoster";
import { SeriesStatusBadge } from "@/components/SeriesStatusBadge";
import { WatchedBadge } from "@/components/WatchedBadge";
import { WatchProviderChips } from "@/components/WatchProvidersMx";
import type { CoverflowTitle } from "@/components/coverflow/types";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";
import {
  COVERFLOW_FAR_POSTER_SIZES,
  COVERFLOW_PAGE_POSTER_SIZES,
  COVERFLOW_SHEET_POSTER_SIZES,
} from "@/lib/coverflow-metrics";
import {
  formatImdbRating,
  formatRating,
  PLATFORM_SERVICE_LABEL,
  TITLE_KIND_LABEL,
} from "@/lib/labels";
import { PICKS_SAVE_LABEL } from "@/lib/mark-seen";
import { deckAvailabilityPlatform, providerDisplayName } from "@/lib/streaming-platforms";
import type { Platform } from "@/db/enums";
import type { QueuePlace } from "@/lib/queue-place";
import { recoPreviewHref } from "@/lib/tonight/reco-card";

const DeckAvailabilityMark = ({
  title,
  platform,
}: {
  title: CoverflowTitle;
  platform: Platform | null;
}) => {
  if (platform) {
    return (
      <div className="mb-1.5 flex min-w-0 items-center gap-1.5">
        <PlatformLogo
          platform={platform}
          size={20}
          className="ring-1 ring-white/25"
        />
        <span className="truncate text-sm font-semibold text-white">
          {PLATFORM_SERVICE_LABEL[platform]}
        </span>
      </div>
    );
  }

  const provider = title.flatrateProviders?.[0];
  if (!provider) {
    return null;
  }

  return (
    <WatchProviderChips
      providers={[provider]}
      max={1}
      className="mb-1.5 justify-start"
    />
  );
};

type DeckCardProps = {
  title: CoverflowTitle;
  index: number;
  compact?: boolean;
  nearFocus?: boolean;
  /** A phone-sized deck, four or more places from the hero: culled, and one crossing away from being culled still, so a small poster is enough and the big one loads before the card shows (FIL-I58-4, FIL-I58-8). */
  farPoster?: boolean;
  /** Qué ver cinematic: hide on-poster caption (meta lives below). */
  cinematic?: boolean;
  showMarkSeenEye?: boolean;
  onSelect: (index: number) => void;
  /** Whether this card is the focused one now, from the engine (not the DOM class, FIL-62). */
  isFocused: (index: number) => boolean;
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  registerNode: (index: number, node: HTMLElement | null) => void;
  onMarkedSeen?: (titleId: string) => void;
  onMarkSeenError?: (titleId: string) => void;
  /** Esta noche: the stub tore — fire the sala light leak. */
  onStubCommit?: () => void;
  /** Hold (or right-click) the hero card to open the card menu (lists). Esta noche uses its sala. */
  onOpenMenu?: (title: CoverflowTitle) => void;
  /** IMDb, rating and platform live in the footer chips (Esta noche, lists): keep the poster face clean. */
  chipsInFooter?: boolean;
  /** The card the deck opened on: its stub may «breathe» once a day (FIL-I21-2). */
  isOpeningHero?: boolean;
};

const STAMP_MS = 520;

/**
 * The thin box the engine moves (FIL-I58-3): transform, opacity, z-index and visibility are
 * written here, so a frame restyles this one element and not the whole card inside it.
 */
const CardMover = ({ children }: { children: React.ReactNode }) => (
  <div data-coverflow-mover className="coverflow-card-mover absolute inset-0 origin-center">
    {children}
  </div>
);

export const DeckCard = memo(function DeckCard({
  title,
  index,
  compact = false,
  nearFocus = false,
  farPoster = false,
  cinematic = false,
  showMarkSeenEye = false,
  onSelect,
  isFocused,
  onPointerDown,
  registerNode,
  onMarkedSeen,
  onMarkSeenError,
  onStubCommit,
  onOpenMenu,
  chipsInFooter = false,
  isOpeningHero = false,
}: DeckCardProps) {
  const sala = useTonight();
  const tonight = title.tonight;
  const isTonight = Boolean(tonight && sala && cinematic && !compact);
  const holdable = isTonight || Boolean(onOpenMenu && cinematic && !compact);
  const showStub = deckShowsStub(compact, title.watched);
  const isReco = isTonight && tonight?.source === "reco";
  const recoSaved = Boolean(isReco && tonight?.reco?.saved);
  const [stamped, setStamped] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);
  const [pressing, setPressing] = useState(false);
  const openMenu = () => {
    if (isTonight && sala) {
      sala.onOpenMenu(title);
    } else {
      onOpenMenu?.(title);
    }
  };
  const longPress = useLongPress(
    () => {
      if (!holdable) {
        return;
      }
      navigator.vibrate?.(12);
      openMenu();
    },
    { onPressChange: setPressing },
  );
  // «···» beside the stub (FIL-I21-2): the hold menu, in plain sight. Hold still works.
  const menuTab = showStub && holdable;
  // Says what TonightCardMenu actually offers for this card: a recommendation or a queue film.
  const menuTabLabel = !isTonight
    ? "Más acciones: mover a otra lista, quitar de la lista"
    : isReco
      ? "Más acciones: ver detalles, Quiero ver, ver esta noche, no me interesa"
      : "Más acciones: ahora no, mover a una lista, quitar de Quiero ver";
  const imdbLabel = formatImdbRating(title.imdbRating);
  const availabilityPlatform = deckAvailabilityPlatform(title);
  const availabilityLabel = availabilityPlatform
    ? PLATFORM_SERVICE_LABEL[availabilityPlatform]
    : (title.flatrateProviders?.[0] ? providerDisplayName(title.flatrateProviders[0]) : undefined);
  const posterSizes = compact
    ? COVERFLOW_SHEET_POSTER_SIZES
    : farPoster
      ? COVERFLOW_FAR_POSTER_SIZES
      : COVERFLOW_PAGE_POSTER_SIZES;
  const showCaption = !compact && !cinematic;
  const poster = (
    <PosterImage
      name={title.name}
      posterPath={title.posterPath}
      priority={nearFocus}
      sizes={posterSizes}
      responsive
      className="absolute inset-0 h-full w-full rounded-none [aspect-ratio:auto]"
    />
  );

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (isFocused(index)) {
      return;
    }

    event.preventDefault();
    onSelect(index);
  };

  const handleDragStart = (event: React.DragEvent<HTMLAnchorElement>) => {
    event.preventDefault();
  };

  // Stable: a new ref function per render made React detach and re-attach it, and the engine
  // repainted the card from scratch each time (FIL-I58-4).
  const handleRef = useCallback(
    (node: HTMLElement | null) => {
      rootRef.current = node;
      registerNode(index, node);
    },
    [index, registerNode],
  );

  // React renders the className without `is-focused` (the engine paints it): a re-render
  // while the card is centred (the hold's press state) must not take it away (FIL-62).
  useLayoutEffect(() => {
    const node = rootRef.current;
    if (node && isFocused(index) && !node.classList.contains("is-focused")) {
      node.classList.add("is-focused");
    }
  });

  if (title.closing && sala) {
    // The closing card (FIL-I21-6): the deck's floor made visible. Same transforms as any
    // card (face + dim markers), no ficha, no stub, no hold menu.
    return (
      <CardMover>
      <article
        ref={handleRef}
        id={`coverflow-item-${title.id}`}
        role="option"
        aria-selected={nearFocus}
        aria-label="Fin del mazo de hoy"
        className="coverflow-card is-cinematic is-closing absolute inset-0"
        onPointerDown={onPointerDown}
      >
        <div
          data-coverflow-face
          style={{ "--deal-i": index } as CSSProperties}
          className="coverflow-card-face closing-card-face relative block h-full overflow-hidden rounded-[22px]"
          onClick={() => {
            if (!isFocused(index)) {
              onSelect(index);
            }
          }}
        >
          <ClosingCardContent
            stats={sala.closing}
            lenses={sala.closing.lenses}
            onRestart={sala.closing.onRestart}
            tabbable={nearFocus}
          />
          <span data-coverflow-dim className="coverflow-card-dim" aria-hidden />
        </div>
      </article>
      </CardMover>
    );
  }

  if (title.portal && sala) {
    // A door card (FIL-I26-3, «¿Las viste?»): like the closing card, the face is the message.
    const portal = title.portal;
    return (
      <CardMover>
      <article
        ref={handleRef}
        id={`coverflow-item-${title.id}`}
        role="option"
        aria-selected={nearFocus}
        aria-label={portal.title}
        className="coverflow-card is-cinematic is-closing absolute inset-0"
        onPointerDown={onPointerDown}
      >
        <div
          data-coverflow-face
          style={{ "--deal-i": index } as CSSProperties}
          className="coverflow-card-face closing-card-face relative block h-full overflow-hidden rounded-[22px]"
          onClick={() => {
            if (!isFocused(index)) {
              onSelect(index);
            }
          }}
        >
          <div className="closing-card-content">
            <p className="closing-card-eyebrow">{portal.eyebrow}</p>
            <h2 className="closing-card-title font-serif">{portal.title}</h2>
            <p className="closing-card-counters">{portal.body}</p>
            <div className="closing-card-actions">
              <Link
                href={portal.href}
                tabIndex={nearFocus ? 0 : -1}
                onPointerDown={(event) => event.stopPropagation()}
                className={cn("closing-card-primary press-scale", focusRing)}
              >
                {portal.cta}
              </Link>
            </div>
          </div>
          <span data-coverflow-dim className="coverflow-card-dim" aria-hidden />
        </div>
      </article>
      </CardMover>
    );
  }

  const handleStubSaved = (place: QueuePlace | null) => {
    setStamped(true);
    onMarkedSeen?.(title.id);
    window.setTimeout(() => {
      void flyPosterToProfile(rootRef.current, tmdbPosterUrl(title.posterPath, "w185")).then(
        () => sala?.onWatched(title, place),
      );
    }, STAMP_MS);
  };

  const handleStubError = (message: string) => {
    setStamped(false);
    onMarkSeenError?.(title.id);
    sala?.onWatchError(title, message);
  };

  return (
    <CardMover>
    <article
      ref={handleRef}
      id={`coverflow-item-${title.id}`}
      role="option"
      aria-selected={nearFocus}
      className={cn(
        "coverflow-card absolute inset-0",
        compact && "is-compact",
        cinematic && "is-cinematic",
        isTonight && "is-tonight",
        holdable && "is-holdable",
        showStub && "has-stub",
        menuTab && "has-menu-tab",
        stamped && "is-stamped",
        pressing && "is-pressing",
      )}
      onPointerDown={(event) => {
        onPointerDown(event);
        if (holdable) {
          longPress.onPointerDown(event);
        }
      }}
      onPointerMove={holdable ? longPress.onPointerMove : undefined}
      onPointerUp={holdable ? longPress.onPointerUp : undefined}
      onPointerCancel={holdable ? longPress.onPointerCancel : undefined}
      onPointerLeave={holdable ? longPress.onPointerLeave : undefined}
      onContextMenu={
        holdable
          ? (event) => {
              event.preventDefault();
              openMenu();
            }
          : undefined
      }
    >
      <Link
        // A recommendation has no Title yet: its ficha is the preview by TMDB (FIL-I8).
        href={isReco ? (recoPreviewHref(title) ?? "/") : `/titulos/${title.id}`}
        tabIndex={nearFocus ? 0 : -1}
        aria-label={`${title.name}${title.year ? ` (${title.year})` : ""}${
          availabilityLabel ? ` en ${availabilityLabel}` : ""
        }${isReco ? (recoSaved ? ", ya en Quiero ver" : ", recomendada, no está en Quiero ver") : ""}`}
        onClick={(event) => {
          handleClick(event);
          if (isReco && !event.defaultPrevented) {
            event.preventDefault();
            sala?.onOpenReco(title);
            return;
          }
          if (isTonight && !event.defaultPrevented) {
            sala?.onOpened(title);
          }
        }}
        onDragStart={handleDragStart}
        data-coverflow-face
        style={{ "--deal-i": index } as CSSProperties}
        className={cn(
          "coverflow-card-face relative block h-full cursor-inherit overflow-hidden bg-surface [&_img]:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
          cinematic
            ? "rounded-[22px] border-0"
            : "rounded-poster border",
        )}
        draggable={false}
      >
        {compact ? (
          poster
        ) : (
          <SharedPoster titleId={title.id} className="absolute inset-0">
            {poster}
          </SharedPoster>
        )}
        <span data-coverflow-dim className="coverflow-card-dim" aria-hidden />
        <span className="coverflow-card-specular" aria-hidden />
        {/* A light sweep crosses Hoy's hero every few seconds (FIL-I46-2). */}
        {isTonight ? <span className="coverflow-card-sheen" aria-hidden /> : null}
        {holdable ? <span className="coverflow-card-hold" aria-hidden /> : null}
        {!compact && title.watched && !isTonight ? (
          <WatchedBadge
            compact
            className={cn(
              "absolute z-10",
              cinematic && imdbLabel && !chipsInFooter
                ? "bottom-2.5 left-2.5"
                : "left-2 top-2",
            )}
          />
        ) : null}
        {stamped ? (
          <span className="visto-stamp" aria-hidden="true">
            Visto
          </span>
        ) : null}
        {cinematic && !chipsInFooter && imdbLabel && title.imdbRating != null ? (
          <span
            data-deck-imdb-badge
            aria-label={imdbLabel}
            className="pointer-events-none absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-black/85 px-2 py-0.5 text-sm font-semibold leading-none text-white shadow-[0_2px_8px_rgba(0,0,0,0.45)] ring-1 ring-white/15 backdrop-blur-[2px]"
          >
            <span className="text-sm text-star" aria-hidden>
              ★
            </span>
            <span>
              IMDb {title.imdbRating.toFixed(1)}
            </span>
          </span>
        ) : null}
        {cinematic && !chipsInFooter && availabilityPlatform ? (
          <span
            data-deck-platform-badge
            aria-hidden
            className="pointer-events-none absolute right-2.5 top-2.5 z-10"
          >
            <PlatformLogo
              platform={availabilityPlatform}
              size={22}
              className="rounded-[5px] shadow-[0_2px_8px_rgba(0,0,0,0.4)] ring-1 ring-white/25"
            />
          </span>
        ) : null}
        {title.addedBy ? (
          // Canvas «Avatar de quien agregó»: 20 px, 6 px from the corner. On the right: «Visto» has the left one (05-14).
          <span className="pointer-events-none absolute right-1.5 top-1.5 z-10">
            <PersonAvatar person={title.addedBy} size={20} />
          </span>
        ) : null}
        {!cinematic &&
        !compact &&
        title.kind === "SERIES" &&
        title.seriesStatus &&
        !(showMarkSeenEye && !title.watched) ? (
          <SeriesStatusBadge
            status={title.seriesStatus}
            compact
            className="absolute right-2 top-2 z-10"
          />
        ) : null}
        {showCaption ? (
          <div
            data-coverflow-caption
            className="coverflow-card-caption absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-3 pt-10"
          >
            <DeckAvailabilityMark title={title} platform={availabilityPlatform} />
            <p className="truncate text-sm text-white/80">
              {TITLE_KIND_LABEL[title.kind]}
              {title.year ? ` · ${title.year}` : ""}
            </p>
            <p className="truncate font-serif text-sm leading-tight text-white">
              {title.name}
            </p>
            {/* Your rating in gold, or IMDb's in white: both do not fit under a poster. */}
            {title.rating != null ? (
              <p className="truncate text-sm text-star">{formatRating(title.rating)}</p>
            ) : imdbLabel ? (
              <p className="truncate text-sm text-white/80">{imdbLabel}</p>
            ) : null}
          </div>
        ) : null}
      </Link>
      {showStub ? (
        <TicketStub
          titleId={title.id}
          titleName={title.name}
          rating={title.rating}
          review={title.review}
          platform={availabilityPlatform ?? undefined}
          breathe={isOpeningHero && isTonight}
          onCommit={onStubCommit}
          onSaved={handleStubSaved}
          onError={handleStubError}
          toastOnError={stubToastsItsOwnError(sala)}
          saveSeen={isReco && sala ? (formData) => sala.markRecoSeen(title, formData) : undefined}
        />
      ) : null}
      {menuTab ? (
        <button
          type="button"
          aria-label={menuTabLabel}
          aria-haspopup="dialog"
          data-no-sheet-drag=""
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            openMenu();
          }}
          className={cn("ticket-stub-tab", focusRing)}
        >
          <span className="ticket-stub-notch is-left" aria-hidden="true" />
          <span className="ticket-stub-notch is-right" aria-hidden="true" />
          <MoreDots />
        </button>
      ) : null}
      {showMarkSeenEye && !title.watched ? (
        <MarkSeenEye
          titleId={title.id}
          titleName={title.name}
          rating={title.rating}
          review={title.review}
          size={compact ? "queue" : "hero"}
          saveLabel={PICKS_SAVE_LABEL}
          onSaved={() => onMarkedSeen?.(title.id)}
          onError={() => onMarkSeenError?.(title.id)}
        />
      ) : null}
    </article>
    </CardMover>
  );
});

const MoreDots = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <circle cx="5.5" cy="12" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="18.5" cy="12" r="1.9" />
  </svg>
);

