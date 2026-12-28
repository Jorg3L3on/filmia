"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { WatchlistClosingCard } from "@/components/watchlist/WatchlistClosingCard";
import { WatchlistMarathon } from "@/components/watchlist/WatchlistMarathon";
import { WatchlistHeroCompact } from "@/components/watchlist/WatchlistHeroCompact";
import { WatchlistReorderList } from "@/components/watchlist/WatchlistReorderList";
import { useWatchlistEditing } from "@/components/watchlist/WatchlistEditing";
import { WatchlistRow } from "@/components/watchlist/WatchlistRow";
import { WatchlistSheets } from "@/components/watchlist/WatchlistSheets";
import { WatchlistStage } from "@/components/watchlist/WatchlistStage";
import { WatchlistStickyBar } from "@/components/watchlist/WatchlistStickyBar";
import type { FichaView, MoveList, WatchlistQueue } from "@/components/watchlist/types";
import { useExpandedFicha } from "@/components/watchlist/useExpandedFicha";
import { useFichaViews } from "@/components/watchlist/useFichaViews";
import { useWatchlistActions } from "@/components/watchlist/useWatchlistActions";
import { useWatchlistKeyboard } from "@/components/watchlist/useWatchlistKeyboard";
import { isNight, remainingMinutes } from "@/lib/tonight/time";
import { pickMarathon } from "@/lib/tonight/double-feature";
import type { NightEnds } from "@/lib/tonight/types";
import { safeAreaStickyUnderHeaderClass } from "@/lib/ui";
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/use-media-query";
import { useMountedNow } from "@/lib/use-mounted-now";
import { heroEyebrow } from "@/lib/watchlist-empty";
import type { WatchlistFicha as WatchlistFichaRow } from "@/lib/watchlist-ficha";
import type { WatchlistQuery } from "@/lib/watchlist-query";

type WatchlistCarteleraProps = {
  /** The whole list, in its manual order (reordering always works on all of it). */
  fichas: WatchlistFichaRow[];
  /** What the header's scope, filters and order leave, in that order (FIL-I34). */
  displayIds?: readonly string[];
  listId: string;
  /** The order of Mi orden as the person left it, saved or on its way (`WatchlistView` owns it). */
  queue: WatchlistQueue;
  moveLists?: readonly MoveList[];
  nightEnds: NightEnds;
  pinnedTitleId?: string | null;
  /** Active order: the hero's eyebrow says what the first row is and the ranks step aside (FIL-I24-4). */
  order?: Pick<WatchlistQuery, "sort" | "dir">;
  /** Nothing left after filtering (the header's exits). */
  emptyState?: ReactNode;
  /** Filters or an order paused while reordering. */
  paused?: { filters: number; order: boolean } | null;
};

const NO_LISTS: readonly MoveList[] = [];
const STAGGER_CAP = 12;

/**
 * Quiero ver «La cartelera»: compact hero for #1, dense fichas that unfold in
 * place, swipe / long-press actions, Reordenar, and a stage on desktop.
 */
export const WatchlistCartelera = ({
  fichas,
  displayIds,
  listId,
  queue,
  moveLists = NO_LISTS,
  nightEnds,
  pinnedTitleId = null,
  order: sortQuery = { sort: null, dir: null },
  emptyState = null,
  paused = null,
}: WatchlistCarteleraProps) => {
  const router = useRouter();
  const now = useMountedNow();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const byId = useMemo(() => new Map(fichas.map((ficha) => [ficha.id, ficha])), [fichas]);
  const { value: order, isPending, run } = queue;

  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(() => new Set());
  // Reorder mode lives in the page's provider when the compact header owns the button (FIL-I21-7).
  const sharedEditing = useWatchlistEditing();
  const [localEditing, setLocalEditing] = useState(false);
  const isEditing = sharedEditing ? sharedEditing.isEditing : localEditing;
  const setIsEditing = sharedEditing ? sharedEditing.setIsEditing : setLocalEditing;
  const { expandedId, toggle, close: closeExpanded } = useExpandedFicha();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stampedId, setStampedId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(pinnedTitleId);
  const [snoozed, setSnoozed] = useState<ReadonlyMap<string, Date>>(() => new Map());
  const [notes, setNotes] = useState<ReadonlyMap<string, string | null>>(() => new Map());
  const [markTarget, setMarkTarget] = useState<FichaView | null>(null);
  const [menuTarget, setMenuTarget] = useState<FichaView | null>(null);
  const [noteTarget, setNoteTarget] = useState<FichaView | null>(null);
  const [moveTarget, setMoveTarget] = useState<FichaView | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  const hide = useCallback((id: string) => setHiddenIds((current) => new Set(current).add(id)), []);
  const restore = useCallback(
    (id: string) =>
      setHiddenIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      }),
    [],
  );
  const setSnoozedUntil = useCallback((id: string, until: Date | null) => {
    setSnoozed((current) => {
      const next = new Map(current);
      if (until) next.set(id, until);
      else next.delete(id);
      return next;
    });
  }, []);
  const setNote = useCallback((id: string, note: string | null) => {
    setNotes((current) => new Map(current).set(id, note));
  }, []);

  const views = useFichaViews({ order, byId, hiddenIds, now, nightEnds, notes, snoozed, pinnedId });
  const sort = sortQuery.sort;
  // Reordering shows the whole list with filters paused; otherwise the header's result. In Mi
  // orden the optimistic order wins (a move shows before the server answers).
  const visible = useMemo(() => {
    if (isEditing || !displayIds) return views;
    if (sort === null) {
      const shown = new Set(displayIds);
      return views.filter((view) => shown.has(view.id));
    }
    const byView = new Map(views.map((view) => [view.id, view]));
    return displayIds.flatMap((id) => byView.get(id) ?? []);
  }, [displayIds, isEditing, sort, views]);
  const visibleIds = visible.map((view) => view.id);
  const visibleSet = new Set(visibleIds);
  const hiddenInOrder = order.filter((id) => !visibleSet.has(id));
  // Desktop (FIL-I24-6): no compact hero; the list starts at #1 and the sticky stage is the hero.
  const hero = isDesktop ? null : (visible[0] ?? null);
  const rows = isDesktop ? visible : visible.slice(1);
  const first = visible[0] ?? null;
  const selected = (selectedId && visible.find((view) => view.id === selectedId)) || first || null;

  const actions = useWatchlistActions({
    listId,
    order,
    visibleIds,
    hiddenInOrder,
    run,
    hide,
    restore,
    setStampedId,
    setPinnedId,
    setSnoozedUntil,
    setNote,
    later,
  });

  const openMark = useCallback((ficha: FichaView) => {
    setMenuTarget(null);
    setMarkTarget(ficha);
  }, []);
  const select = useCallback((ficha: FichaView) => setSelectedId(ficha.id), []);
  const openMenu = useCallback((ficha: FichaView) => setMenuTarget(ficha), []);
  const sheetsOpen = Boolean(markTarget || menuTarget || noteTarget || moveTarget);

  useWatchlistKeyboard({
    enabled: isDesktop && !isEditing && !sheetsOpen,
    ids: visibleIds,
    selectedId: selected?.id ?? null,
    onSelect: (id) => setSelectedId(id),
    onOpen: (id) => router.push(`/titulos/${id}`),
    onMark: (id) => {
      const ficha = visible.find((view) => view.id === id);
      if (ficha) openMark(ficha);
    },
  });

  const canReorder = views.length > 1;
  const ranked = sort === null;
  const empty = visible.length === 0;
  // Closing card (FIL-I24-7): how many fit before bedtime, only at night (fit is null by day).
  const fitCount =
    now && isNight(now, nightEnds)
      ? views.filter((view) => view.fit && view.fit.overflowMinutes === 0 && view.fit.remainingMinutes > 0).length
      : null;

  // «Maratón» (FIL-I46-3): only at night, from the films of the view as it is shown.
  const marathon = useMemo(
    () =>
      now && isNight(now, nightEnds)
        ? pickMarathon({ candidates: visible, remainingMinutes: remainingMinutes(now, nightEnds), now })
        : null,
    [nightEnds, now, visible],
  );

  return (
    <div className="relative space-y-4">
      {isEditing ? (
        <WatchlistStickyBar paused={paused} total={views.length} onDone={() => setIsEditing(false)} className={safeAreaStickyUnderHeaderClass} />
      ) : null}

      {empty && !isEditing ? (
        emptyState
      ) : isEditing && canReorder ? (
        <WatchlistReorderList items={visible} isPending={isPending} onMove={actions.move} onReorder={actions.reorder} />
      ) : (
        <div className="lg:flex lg:items-start lg:gap-8">
          <div className="min-w-0 space-y-4 lg:flex-[999_1_560px]">
            {hero ? (
              <WatchlistHeroCompact
                key={hero.id}
                ficha={hero}
                stamped={stampedId === hero.id}
                eyebrow={heroEyebrow(sortQuery, hero.platform?.label)}
                ranked={ranked}
                onMarkSeen={openMark}
                onMenu={openMenu}
              />
            ) : null}
            {rows.length > 0 ? (
              <ol
                // «Sorpréndeme» (FIL-I46-3): a new shuffle deals the rows in again, like a fresh hand.
                key={sort === "random" ? `shuffle-${visibleIds.slice(0, 3).join("-")}` : "list"}
                className={cn("space-y-2.5", sort === "random" && "watchlist-dealt")}
                aria-label={isDesktop ? "Quiero ver" : "Después"}
              >
                {rows.map((ficha, index) => (
                  <WatchlistRow
                    key={ficha.id}
                    index={index}
                    ficha={ficha}
                    rank={isDesktop ? index + 1 : index + 2}
                    lead={isDesktop && index === 0 ? heroEyebrow(sortQuery, ficha.platform?.label) : null}
                    expanded={expandedId === ficha.id}
                    selected={selected?.id === ficha.id}
                    stamped={stampedId === ficha.id}
                    stagger={Math.min(index, STAGGER_CAP)}
                    desktop={isDesktop}
                    // The first folded row may teach the swipe (once a day; the row decides).
                    hint={index === 0 && !isDesktop}
                    ranked={ranked}
                    onToggle={toggle}
                    onSelect={select}
                    onMarkSeen={openMark}
                    onTonight={actions.tonight}
                    onNotTonight={actions.notTonight}
                    onMenu={openMenu}
                  />
                ))}
              </ol>
            ) : null}
            {marathon && !isEditing ? <WatchlistMarathon pick={marathon} /> : null}
            {visible.length > 1 ? <WatchlistClosingCard total={visible.length} fitCount={fitCount} /> : null}
          </div>
          {isDesktop && selected ? (
            <div className="hidden lg:sticky lg:top-[calc(3.5rem+env(safe-area-inset-top)+1rem)] lg:block lg:w-[400px] lg:shrink-0">
              <WatchlistStage ficha={selected} onMarkSeen={openMark} onTonight={actions.tonight} onMenu={openMenu} />
            </div>
          ) : null}
        </div>
      )}

      <WatchlistSheets
        markTarget={markTarget}
        menuTarget={menuTarget}
        noteTarget={noteTarget}
        moveTarget={moveTarget}
        moveLists={moveLists}
        onCloseMark={() => setMarkTarget(null)}
        onWatchedSaved={(ficha, rating, place) => {
          setMarkTarget(null);
          closeExpanded();
          actions.onWatchedSaved(ficha, rating, place);
        }}
        onWatchedError={actions.onWatchedError}
        onCloseMenu={() => setMenuTarget(null)}
        onTonight={actions.tonight}
        onMoveToTop={actions.moveToTop}
        onNote={setNoteTarget}
        onNotTonight={actions.notTonight}
        onRemove={actions.remove}
        onMove={setMoveTarget}
        onCloseMove={() => setMoveTarget(null)}
        onMoveTo={actions.moveToList}
        onCloseNote={() => setNoteTarget(null)}
        onSaveNote={async (ficha, note) => {
          const failed = await actions.saveNote(ficha, note);
          if (failed == null) {
            // Only this ficha's sheet: the person may have closed it and opened another meanwhile.
            setNoteTarget((current) => (current?.id === ficha.id ? null : current));
          }
          return failed;
        }}
      />
    </div>
  );
};
