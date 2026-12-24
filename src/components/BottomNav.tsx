"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ViewTransition, useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { ActiveNavLink } from "@/components/ActiveNavLink";
import { useNavTabMatch } from "@/components/useNavTabMatch";
import { BottomNavShell } from "@/components/BottomNavShell";
import { DockSearchField } from "@/components/DockSearchField";
import { NavIcon } from "@/components/NavIcon";
import { ProfileAvatarLink } from "@/components/profile/ProfileAvatarLink";
import { useHoyNovedad } from "@/components/tonight/act-two/useHoyNovedad";
import { cn } from "@/lib/cn";
import { dockSearch, readLastDockTab, writeLastDockTab } from "@/lib/dock-search";
import {
  DOCK_SEARCH_TRANSITION,
  isJuegoPlayPath,
  isMobileNavCurrent,
  isProfilePath,
  mobileNavItems,
  mobileNavSearch,
  mobileNavSearchSlot,
  profileNavOrigin,
  showsFloatingAvatar,
} from "@/lib/nav";
import { dockStretchScale } from "@/lib/motion-style";
import { focusRing, glassIconClass, glassPillClass } from "@/lib/ui";

/** Grid column for a tab: tabs flow around the center Buscar disc. */
const columnFor = (index: number) =>
  index < mobileNavSearchSlot ? index : index + 1;

const subscribeNoop = () => () => {};
const todayDay = () => new Date().getDate();
const noDay = () => null;
const noTab = () => null;

/** Day number for the Hoy glyph; null during SSR/hydration so markup matches. */
const useTodayDay = () => useSyncExternalStore(subscribeNoop, todayDay, noDay);

/**
 * Only the dock's own taps (disc → Buscar, left disc → back) morph; tab to tab,
 * browser back and every other navigation leave the dock alone.
 */
const DOCK_MORPH = { [DOCK_SEARCH_TRANSITION]: "morph", default: "none" } as const;

/** Glass of the dock pill, shared by the Buscar field. */
export const dockGlassClass =
  "border border-white/12 bg-[rgb(12_16_24/0.72)] shadow-panel backdrop-blur-2xl backdrop-saturate-180 supports-[backdrop-filter]:bg-[rgb(12_16_24/0.45)] before:pointer-events-none before:absolute before:inset-x-5 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/40 before:to-transparent";

/**
 * The tab Buscar was opened from (Hoy until we know). Tracked during render so
 * the morph's first frame already shows the right icon; sessionStorage only
 * covers a reload straight into /buscar.
 */
/** Tabs plus Perfil (the avatar): Perfil is an origin too, so a ficha opened from it lights no tab. */
const originItems = [...mobileNavItems, profileNavOrigin];
type OriginItem = (typeof originItems)[number];

const useOriginTab = (pathname: string, searchMode: boolean): OriginItem => {
  const current: OriginItem | undefined = isProfilePath(pathname)
    ? profileNavOrigin
    : mobileNavItems.find((item) => isMobileNavCurrent(item.href, pathname));
  const [lastTab, setLastTab] = useState<string | null>(null);
  if (current && current.href !== lastTab) {
    setLastTab(current.href);
  }

  useEffect(() => {
    if (current) {
      writeLastDockTab(current.href);
    }
  }, [current]);

  // Server snapshot null, so hydration matches; the stored tab shows right after.
  const storedTab = useSyncExternalStore(subscribeNoop, readLastDockTab, noTab);
  const href = current?.href ?? lastTab ?? (searchMode ? storedTab : null);
  return originItems.find((item) => item.href === href) ?? mobileNavItems[0];
};

/**
 * Floating glass dock: four tabs + center Buscar disc, sliding glass pill on
 * the active tab. On /buscar it changes shape: the tabs fold into one disc on
 * the left (the tab you came from) and the center disc stretches into the search
 * field, which moves to the top of the screen under the header, where people
 * expect a search box (it used to ride at the bottom, above the keyboard).
 */
export const BottomNav = ({ initial = null }: { initial?: string | null }) => {
  const pathname = usePathname();
  const day = useTodayDay();
  const searchMode = isMobileNavCurrent(mobileNavSearch.href, pathname);
  const origin = useOriginTab(pathname, searchMode);
  const matchTab = useNavTabMatch();
  const activeIndex = mobileNavItems.findIndex((item) => matchTab(item.href, pathname));
  const activeColumn = activeIndex === -1 ? null : columnFor(activeIndex);
  const novedad = useHoyNovedad(pathname === "/");

  // Leaving Buscar: the next visit starts from its own URL, not the last words.
  useEffect(() => {
    if (!searchMode) {
      dockSearch.reset();
    }
  }, [searchMode]);

  if (isJuegoPlayPath(pathname)) {
    return null;
  }

  if (searchMode) {
    return (
      <>
        <SearchDock origin={origin} day={day} initial={initial} />
        {/* The person view hides Buscar's row on phones and keeps the tabs at the bottom (FIL-I44-9). */}
        <TabDock day={day} matchTab={matchTab} activeColumn={null} novedad={novedad} persona />
      </>
    );
  }

  return (
    <>
      {showsFloatingAvatar(pathname) ? <ProfileAvatarLink initial={initial} placement="float" /> : null}
      <TabDock day={day} matchTab={matchTab} activeColumn={activeColumn} novedad={novedad} />
    </>
  );
};

type TabDockProps = {
  day: number | null;
  matchTab: (href: string, pathname: string) => boolean;
  activeColumn: number | null;
  /** Buscar's person view: no shared morph names (the search dock owns them on that page). */
  persona?: boolean;
  /** Hoy's second act changed since the last visit (FIL-I47-2): a dot on the Hoy tab. */
  novedad?: boolean;
};

type MorphProps = { name: string; off: boolean; children: ReactNode };

/** Two docks may be on screen in Buscar: only the real one carries the morph names. */
const Morph = ({ name, off, children }: MorphProps) =>
  off ? (
    <>{children}</>
  ) : (
    <ViewTransition name={name} share={DOCK_MORPH} default="none">
      {children}
    </ViewTransition>
  );

/**
 * The sliding glass pill (FIL-I46-1): the outer span slides on the cut curve while the
 * glass inside stretches toward the new tab and gathers back. Tap boxes are untouched: the
 * pill is decoration under the links. No stretch on first paint or when it hides.
 */
const DockIndicator = ({ activeColumn }: { activeColumn: number | null }) => {
  const [shown, setShown] = useState(activeColumn);
  const [jump, setJump] = useState<{ key: number; distance: number } | null>(null);
  if (activeColumn !== shown) {
    setShown(activeColumn);
    if (shown !== null && activeColumn !== null) {
      setJump((prev) => ({ key: (prev?.key ?? 0) + 1, distance: Math.abs(activeColumn - shown) }));
    }
  }

  return (
    <span
      aria-hidden
      data-dock-indicator
      className={cn(
        "dock-indicator pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/5)] rounded-full",
        activeColumn === null && "opacity-0",
      )}
      style={{ transform: `translateX(${(activeColumn ?? 0) * 100}%)` }}
    >
      <span
        key={jump?.key ?? 0}
        className={cn(glassPillClass, "dock-indicator-glass", jump && "is-stretching")}
        style={jump ? ({ "--dock-stretch": dockStretchScale(jump.distance) } as CSSProperties) : undefined}
      />
    </span>
  );
};

const TabDock = ({ day, matchTab, activeColumn, persona = false, novedad = false }: TabDockProps) => {
  return (
    <BottomNavShell persona={persona}>
      <Morph name="dock-shell" off={persona}>
        <div
          data-dock-shell
          className={cn(dockGlassClass, "relative grid h-16 grid-cols-5 items-center rounded-full px-1")}
        >
          <DockIndicator activeColumn={activeColumn} />
          {mobileNavItems.map((item, index) => {
            const tab = (
              <ActiveNavLink
                key={item.href}
                href={item.href}
                match={matchTab}
                aria-label={item.icon === "today" && novedad ? `${item.label}, hay novedades` : item.label}
                data-nav={item.icon}
                className={(isCurrent) =>
                  cn(
                    "tab-transition press-scale relative z-10 flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-caption font-medium outline-none",
                    focusRing,
                    isCurrent ? "text-paper" : "text-mist hover:text-paper",
                  )
                }
              >
                {(isCurrent) => (
                  <>
                    <span className={cn("contents", isCurrent && item.icon === "ticket" && "text-accent")}>
                      <NavIcon name={item.icon} day={item.icon === "today" ? day : null} />
                    </span>
                    {item.icon === "today" && novedad ? <span className="dock-novedad" aria-hidden="true" /> : null}
                    <span
                      className={cn(
                        "max-w-full truncate text-center leading-tight",
                        !isCurrent && "opacity-60",
                      )}
                    >
                      {item.label}
                    </span>
                  </>
                )}
              </ActiveNavLink>
            );

            if (index !== mobileNavSearchSlot) {
              return tab;
            }

            return [
              <div
                key="search"
                className="relative z-10 flex justify-center"
                onClickCapture={dockSearch.requestFocus}
              >
                <Morph name="dock-search" off={persona}>
                  <ActiveNavLink
                    href={mobileNavSearch.href}
                    match={isMobileNavCurrent}
                    aria-label={mobileNavSearch.label}
                    data-nav={mobileNavSearch.icon}
                    transitionTypes={[DOCK_SEARCH_TRANSITION]}
                    className={cn(glassIconClass, "dock-search size-12")}
                  >
                    <NavIcon name={mobileNavSearch.icon} />
                  </ActiveNavLink>
                </Morph>
              </div>,
              tab,
            ];
          })}
        </div>
      </Morph>
    </BottomNavShell>
  );
};

/**
 * The dock on /buscar: [disc back] + [field at the top]. The disc is the tab
 * you came from, or, while a person opened from a search is on screen, the
 * one «atrás» to those results (FIL-I22-6).
 */
const SearchDock = ({ origin, day, initial }: { origin: OriginItem; day: number | null; initial: string | null }) => {
  const { back } = useSyncExternalStore(dockSearch.subscribe, dockSearch.getSnapshot, dockSearch.getServerSnapshot);
  const discClass = cn(
    dockGlassClass,
    // The glass highlight is a hairline across the top: on a round disc it reads as a stray white line.
    "before:hidden press-scale relative flex size-[3.375rem] shrink-0 items-center justify-center rounded-full text-paper",
    focusRing,
  );
  return (
      <BottomNavShell placement="top">
        {/* Results fade out under the field instead of colliding with it. */}
        <div
          aria-hidden
          data-search-dock
          className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[calc(4.75rem+env(safe-area-inset-top))] bg-gradient-to-b from-canvas via-canvas/95 to-canvas/0"
        />
        {/* The person view hides this row on phones: its hero carries «atrás» and the search disc (FIL-I45). */}
        <div data-search-dock className="flex items-center gap-2.5">
          <ViewTransition name="dock-shell" share={DOCK_MORPH} default="none">
            {back ? (
              // A person opened from a search (FIL-I22-6): the one «atrás» goes to its results, inside Buscar (no morph).
              <Link
                href={back.href}
                aria-label={`Volver a los resultados de «${back.query}»`}
                data-nav="search-back"
                className={discClass}
              >
                <span className="relative flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="absolute -left-3.5 size-3.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m14 6-6 6 6 6" />
                  </svg>
                  <NavIcon name={mobileNavSearch.icon} />
                </span>
              </Link>
            ) : (
              <Link
                href={origin.href}
                transitionTypes={[DOCK_SEARCH_TRANSITION]}
                aria-label={`Volver a ${origin.label}`}
                data-nav={origin.icon}
                className={discClass}
              >
                <NavIcon name={origin.icon} day={origin.icon === "today" ? day : null} />
              </Link>
            )}
          </ViewTransition>
          <ViewTransition name="dock-search" share={DOCK_MORPH} default="none">
            <DockSearchField />
          </ViewTransition>
          {/* Perfil's avatar ends Buscar's row: the field owns the top of the screen here (FIL-I60-1). */}
          <ProfileAvatarLink initial={initial} placement="inline" />
        </div>
      </BottomNavShell>
  );
};
