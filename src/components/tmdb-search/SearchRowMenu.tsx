"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { PosterImage } from "@/components/PosterImage";
import { MatchText, SearchFactsBlock, SearchOriginalTitle } from "@/components/tmdb-search/SearchPosterTile";
import { SearchResultRowBody, type SearchRowStatus } from "@/components/tmdb-search/SearchResultRow";
import { cn } from "@/lib/cn";
import { markMatch } from "@/lib/search-match";
import type { SearchResultFacts } from "@/lib/search-result-facts";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import { diaryDayLabel } from "@/lib/title-preview";
import { focusRing, glassRowClass } from "@/lib/ui";

/** How the menu opened: a touch hold skips the focus ring (FIL-I22-1); mouse, pen and keyboard get it. */
export type SearchMenuVia = "touch" | "pointer";

export type SearchMenuTarget = {
  result: TmdbCatalogResult;
  anchor: DOMRect;
  via?: SearchMenuVia;
  /** Held on Buscar's wall: the sheet with the title's data opens, not the anchored menu. */
  peek?: boolean;
};

/** `via` for a pointer type (`PointerEvent.pointerType`); a contextmenu or key is «pointer». */
export const menuVia = (pointerType: string | null | undefined): SearchMenuVia =>
  pointerType === "touch" ? "touch" : "pointer";

type SearchRowMenuProps = {
  target: SearchMenuTarget | null;
  titleId: string | null;
  status: SearchRowStatus;
  facts: SearchResultFacts | null;
  /** Diario mode: «Vi esto» logs on this day (null = today). */
  logMode: boolean;
  logDate: string | null;
  /** «Ver esta noche» is offered (not watched, not logging). */
  canPin: boolean;
  /** This result is tonight's pin already. */
  pinned: boolean;
  onClose: () => void;
  onWatchlist: () => void;
  onWatched: () => void;
  onPin: () => void;
  onLists: () => void;
  onOpenFicha: () => void;
  /** What lifts over the blur instead of the Buscar row (Cine lifts the held poster). */
  lift?: ReactNode;
  /** Second line under «Quiero ver» (Cine: «Te avisamos el jue 22 oct» for an upcoming film). */
  watchlistHint?: string | null;
  /**
   * Buscar's wall (FIL-I98): instead of the anchored menu, a sheet rises from the bottom with
   * the title's whole data and the same shortcuts. `query` is marked in the title.
   */
  peek?: { query: string } | null;
};

const MENU_WIDTH = 262;
const ITEM_HEIGHT = 46;
const GAP = 10;
/** The dock and the safe area at the bottom of a phone; on /buscar the dock sits at the top, so only the safe area (FIL-I22-7). */
const BOTTOM_CLEARANCE = 96;
const BOTTOM_CLEARANCE_DOCK_ON_TOP = 40;
/** Vistazo: the air between the lifted poster and the sheet (and the top of the screen). */
const PEEK_GAP = 18;

/** Below the row when it fits, above it otherwise; always inside the viewport. */
const menuPosition = (anchor: DOMRect, items: number, bottomClearance: number): CSSProperties => {
  const height = items * ITEM_HEIGHT + 24;
  const viewportHeight = window.innerHeight;
  const below = anchor.bottom + GAP;
  const top =
    below + height <= viewportHeight - bottomClearance
      ? below
      : Math.max(12, anchor.top - GAP - height);
  const left = Math.min(Math.max(12, anchor.left), window.innerWidth - MENU_WIDTH - 12);
  return { top, left, width: MENU_WIDTH };
};

/**
 * Mantener A «Menú anclado» (FIL-I8): the held row lifts over the blurred list
 * and a glass menu opens under it with the shortcuts the old preview sheet
 * had. Tapping outside, Escape or scrolling closes it. With `peek` (Buscar's poster wall,
 * FIL-I98) the held poster lifts and a sheet with the title's data rises instead.
 */
export const SearchRowMenu = ({
  target,
  titleId,
  status,
  facts,
  logMode,
  logDate,
  canPin,
  pinned,
  onClose,
  onWatchlist,
  onWatched,
  onPin,
  onLists,
  onOpenFicha,
  lift,
  watchlistHint = null,
  peek = null,
}: SearchRowMenuProps) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const liftRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const bottomClearance = pathname?.startsWith("/buscar") ? BOTTOM_CLEARANCE_DOCK_ON_TOP : BOTTOM_CLEARANCE;
  /**
   * The pointer that went down on the scrim, if any. The hold that opened the
   * menu ends with a pointerup + click that land on the scrim (it is already
   * over the row): without a pointerdown of their own they are ignored, so the
   * menu stays open until a real tap or click outside (FIL-I22-1).
   */
  const scrimPointerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!target) {
      return;
    }
    scrimPointerRef.current = null;
    const panel = menuRef.current;
    if (target.via === "touch") {
      // A thumb opened it: no item gets the focus ring; the panel takes focus so Escape still works.
      panel?.focus({ preventScroll: true });
    } else {
      panel?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus({ preventScroll: true });
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onClose, { passive: true });
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onClose);
      window.removeEventListener("resize", onClose);
    };
  }, [target, onClose]);

  // Vistazo: a poster held low on the screen would end under the sheet, so it rises to sit just above it.
  useLayoutEffect(() => {
    const sheet = menuRef.current;
    const lifted = liftRef.current;
    if (!target || !peek || !sheet || !lifted) {
      return;
    }
    // offsetTop: where the sheet rests, not where its entrance animation has it now.
    const room = sheet.offsetTop - PEEK_GAP;
    const rise = Math.min(0, Math.max(room - target.anchor.bottom, PEEK_GAP - target.anchor.top));
    lifted.style.setProperty("--vistazo-sube", `${rise}px`);
  }, [target, peek]);

  if (!target || typeof document === "undefined") {
    return null;
  }

  const { result, anchor } = target;
  const watched = status === "watched";
  const inWatchlist = status === "watchlist";
  const items: ReactNode[] = [
    <MenuItem
      key="watchlist"
      label={inWatchlist ? "En Quiero ver" : "Quiero ver"}
      hint={watched ? null : watchlistHint}
      icon={<BookmarkIcon filled={inWatchlist} />}
      disabled={inWatchlist || watched}
      onSelect={onWatchlist}
    />,
    <MenuItem
      key="watched"
      label={logMode ? `Registrar vista · ${diaryDayLabel(logDate)}` : watched ? "La viste" : "Vi esto"}
      icon={logMode || watched ? <CheckIcon /> : <EyeIcon />}
      tone={logMode ? "success" : undefined}
      disabled={watched && !logMode}
      onSelect={onWatched}
    />,
  ];
  if (canPin) {
    items.push(
      <MenuItem
        key="tonight"
        label={pinned ? "Fijada para esta noche" : "Ver esta noche"}
        icon={<MoonIcon filled={pinned} />}
        tone="accent"
        disabled={pinned}
        onSelect={onPin}
      />,
    );
  }
  items.push(
    <MenuItem key="lists" label="Agregar a lista" icon={<ListIcon />} onSelect={onLists} />,
    <span key="sep" aria-hidden="true" className="mx-3 my-1 block h-px bg-white/8" />,
    <MenuItem key="ficha" label="Ver ficha" icon={<ArrowIcon />} tone="muted" onSelect={onOpenFicha} />,
  );

  // Held on a poster (a person's page) the poster lifts; held on a row, the row does.
  const lifted =
    lift ??
    (anchor.height > anchor.width ? (
      <PosterImage name={result.name} posterPath={result.posterPath} sizes="240px" responsive className="rounded-2xl" />
    ) : null);

  const scrim = (
    <div
      className="search-menu-scrim absolute inset-0"
      aria-hidden="true"
      onPointerDown={(event: PointerEvent) => {
        scrimPointerRef.current = event.pointerId;
      }}
      onPointerCancel={() => {
        scrimPointerRef.current = null;
      }}
      onClick={() => {
        // Only a click whose pointer began on the scrim closes (not the release of the opening hold).
        if (scrimPointerRef.current !== null) {
          scrimPointerRef.current = null;
          onClose();
        }
      }}
    />
  );

  if (peek) {
    return createPortal(
      <div className="search-menu fixed inset-0 z-[80]" data-search-peek>
        {scrim}
        <div
          ref={liftRef}
          aria-hidden="true"
          className="search-menu-lift is-poster pointer-events-none fixed"
          style={{ top: anchor.top, left: anchor.left, width: anchor.width, height: anchor.height }}
        >
          {lift ?? <PosterImage name={result.name} posterPath={result.posterPath} sizes="240px" responsive />}
        </div>
        <div
          ref={menuRef}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          aria-label={`Vistazo de ${result.name}`}
          className="buscar-vistazo fixed inset-x-0 bottom-0 mx-auto flex w-full max-w-[30rem] flex-col rounded-t-[1.75rem] px-5 pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] outline-none sm:bottom-6 sm:rounded-[1.75rem]"
          onClick={(event) => event.stopPropagation()}
        >
          <span aria-hidden="true" className="mx-auto mb-3 block h-1 w-9 rounded-full bg-white/25" />
          <p className="font-serif text-[22px] leading-7 tracking-[-0.015em] text-pretty text-paper">
            <MatchText parts={markMatch(result.name, peek.query)} />
          </p>
          <SearchOriginalTitle result={result} query={peek.query} className="mt-0.5 font-serif text-[13px] leading-5 text-paper/80" />
          <SearchFactsBlock result={result} facts={facts} className="mt-1.5" />
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              className={cn("cine-cristal is-buscar press-scale", focusRing)}
              aria-pressed={inWatchlist}
              aria-disabled={inWatchlist || watched || undefined}
              onClick={inWatchlist || watched ? undefined : onWatchlist}
              data-peek-action="watchlist"
            >
              <BookmarkIcon filled={inWatchlist} />
              <span className="truncate">{inWatchlist ? "En Quiero ver" : "Quiero ver"}</span>
            </button>
            <button
              type="button"
              className={cn("cine-cristal is-buscar press-scale", focusRing)}
              aria-pressed={watched && !logMode}
              aria-disabled={(watched && !logMode) || undefined}
              onClick={watched && !logMode ? undefined : onWatched}
              data-peek-action="watched"
            >
              {logMode || watched ? <CheckIcon /> : <EyeIcon />}
              <span className="truncate">{logMode ? "Registrar vista" : watched ? "La viste" : "Vi esto"}</span>
            </button>
          </div>
          <div className="-mx-2 mt-2.5 border-t border-white/10 pt-1.5">
            {canPin ? (
              <MenuItem
                label={pinned ? "Fijada para esta noche" : "Ver esta noche"}
                icon={<MoonIcon filled={pinned} />}
                disabled={pinned}
                onSelect={onPin}
                role="button"
              />
            ) : null}
            <MenuItem label="Agregar a una lista" icon={<ListIcon />} onSelect={onLists} role="button" />
            <MenuItem label="Abrir la ficha" icon={<ArrowIcon />} onSelect={onOpenFicha} role="button" />
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div className="search-menu fixed inset-0 z-[80]">
      {scrim}
      {lifted ? (
        <div
          aria-hidden="true"
          className="search-menu-lift pointer-events-none fixed"
          style={{ top: anchor.top, left: anchor.left, width: anchor.width, height: anchor.height }}
        >
          {lifted}
        </div>
      ) : (
        <div
          aria-hidden="true"
          className={cn(glassRowClass, "search-menu-lift pointer-events-none fixed flex items-center gap-3 bg-[rgb(36_43_51/0.96)] p-2.5")}
          style={{ top: anchor.top, left: anchor.left, width: anchor.width, minHeight: anchor.height }}
        >
          <SearchResultRowBody result={result} titleId={titleId} status={status} facts={facts} />
        </div>
      )}
      <div
        ref={menuRef}
        role="menu"
        tabIndex={-1}
        aria-label={`Acciones de ${result.name}`}
        className="search-menu-panel fixed rounded-[1.375rem] border border-white/14 bg-[rgb(22_26_31/0.94)] p-1.5 shadow-[0_24px_60px_rgb(0_0_0/0.7)] outline-none backdrop-blur-xl"
        style={menuPosition(anchor, items.length - 1, bottomClearance)}
        onClick={(event) => event.stopPropagation()}
      >
        {items}
      </div>
    </div>,
    document.body,
  );
};

const MenuItem = ({
  label,
  hint = null,
  icon,
  tone,
  disabled = false,
  onSelect,
  role = "menuitem",
}: {
  /** The peek sheet is a dialog, not a menu: its rows are plain buttons. */
  role?: "menuitem" | "button";
  label: string;
  hint?: string | null;
  icon: ReactNode;
  tone?: "accent" | "success" | "muted";
  disabled?: boolean;
  onSelect: () => void;
}) => (
  <button
    type="button"
    role={role === "menuitem" ? role : undefined}
    disabled={disabled}
    onClick={onSelect}
    className={cn(
      "flex h-[46px] w-full items-center justify-between gap-3 rounded-2xl px-3.5 text-left text-[15px] text-paper transition-colors duration-[var(--duration-hover)] hover:bg-white/[0.06] disabled:opacity-55 disabled:hover:bg-transparent",
      tone === "accent" && "text-accent-hover",
      tone === "success" && "text-success",
      tone === "muted" && "text-paper/75",
      focusRing,
    )}
  >
    <span className="min-w-0 flex-1">
      <span className="block truncate">{label}</span>
      {hint ? <span className="block truncate text-[11px] leading-tight text-success">{hint}</span> : null}
    </span>
    {icon}
  </button>
);

const iconProps = {
  viewBox: "0 0 24 24",
  className: "size-[18px] shrink-0",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const BookmarkIcon = ({ filled }: { filled: boolean }) => (
  <svg {...iconProps} fill={filled ? "currentColor" : "none"}>
    <path d="M7 4.5h10.5a1 1 0 0 1 1 1V20L12.25 16.5 6 20V5.5a1 1 0 0 1 1-1Z" />
  </svg>
);

const EyeIcon = () => (
  <svg {...iconProps}>
    <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);

const CheckIcon = () => (
  <svg {...iconProps} strokeWidth={2}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m8.5 12.3 2.4 2.4 4.6-5" />
  </svg>
);

const MoonIcon = ({ filled }: { filled: boolean }) => (
  <svg {...iconProps} fill={filled ? "currentColor" : "none"}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z" />
  </svg>
);

const ListIcon = () => (
  <svg {...iconProps}>
    <path d="M6 8h12M6 12h12M6 16h7M16.5 15.5v5M14 18h5" />
  </svg>
);

const ArrowIcon = () => (
  <svg {...iconProps}>
    <path d="M7 17 17 7M9 7h8v8" />
  </svg>
);
