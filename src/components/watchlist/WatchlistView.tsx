"use client";

import "@/components/watchlist/watchlist.css";
import { useMemo } from "react";
import type { Platform } from "@/db/enums";
import { MinePlatformsSetupCta, MissingStreamingDataNote } from "@/components/MinePlatformsNotice";
import { useSavedViews } from "@/components/watchlist/useSavedViews";
import { useRememberedQuery, useWatchlistQuery } from "@/components/watchlist/useWatchlistQuery";
import { WatchlistCartelera } from "@/components/watchlist/WatchlistCartelera";
import { WatchlistEditingProvider, useWatchlistEditing } from "@/components/watchlist/WatchlistEditing";
import { WatchlistEmpty } from "@/components/watchlist/WatchlistEmpty";
import type { WatchlistFacetData } from "@/components/watchlist/WatchlistFiltersSheet";
import { WatchlistHeader } from "@/components/watchlist/WatchlistHeader";
import { WatchlistOfflineNote } from "@/components/watchlist/WatchlistOfflineNote";
import type { MoveList } from "@/components/watchlist/types";
import type { NightEnds } from "@/lib/tonight/types";
import { sameOrderedIds, useStickyOptimistic } from "@/lib/use-optimistic-action";
import { watchlistEmptyCopy, watchlistExits } from "@/lib/watchlist-empty";
import { makeWatchlistCounter } from "@/lib/watchlist-facets";
import type { WatchlistFicha } from "@/lib/watchlist-ficha";
import { filterRows, scopeCounts, sortRows, type WatchlistRow } from "@/lib/watchlist-filters";
import { activeFilterCount } from "@/lib/watchlist-query";
import type { SavedView } from "@/lib/watchlist-views";

type WatchlistViewProps = {
  /** The whole list, manual order. */
  fichas: WatchlistFicha[];
  rows: WatchlistRow[];
  facets: WatchlistFacetData;
  userPlatforms: Platform[];
  listId: string;
  moveLists: MoveList[];
  nightEnds: NightEnds;
  pinnedTitleId: string | null;
  /** Vistas guardadas (FIL-I34-6), pinned first. */
  savedViews: SavedView[];
  /** Server clock (epoch ms): «Agregada» windows and the offline note's «de hoy, 6:40 p. m.». */
  renderedAt: number;
};

/**
 * Quiero ver (FIL-I34): the header decides, the cartelera shows. The whole list comes once;
 * scope, filters and order run here on the client, so «Ver N», the counts and the list always
 * agree, and they keep working offline.
 */
export const WatchlistView = (props: WatchlistViewProps) => (
  <WatchlistEditingProvider canReorder={props.rows.length > 1}>
    <WatchlistViewBody {...props} />
  </WatchlistEditingProvider>
);

const WatchlistViewBody = ({
  fichas,
  rows: savedRows,
  facets,
  userPlatforms,
  listId,
  moveLists,
  nightEnds,
  pinnedTitleId,
  savedViews: initialViews,
  renderedAt,
}: WatchlistViewProps) => {
  const { query, setQuery } = useWatchlistQuery();
  useRememberedQuery(query, setQuery);
  const savedViews = useSavedViews(initialViews);
  const editing = useWatchlistEditing();
  // Named, so a title taken off is still gone after a visit to another page while it saves.
  const serverIds = useMemo(() => fichas.map((ficha) => ficha.id), [fichas]);
  const queue = useStickyOptimistic(serverIds, sameOrderedIds, `quiero-ver:${listId}`);
  const queued = queue.value;
  const rows = useMemo(() => {
    const ids = new Set(queued);
    return savedRows.every((row) => ids.has(row.id)) ? savedRows : savedRows.filter((row) => ids.has(row.id));
  }, [queued, savedRows]);
  const context = useMemo(() => ({ now: renderedAt }), [renderedAt]);
  const count = useMemo(() => makeWatchlistCounter(rows, context), [rows, context]);
  const names = useMemo(
    () => ({
      genres: new Map(facets.genres.map((genre) => [genre.id, genre.name])),
      people: new Map(facets.people.map((person) => [person.id, person.name])),
    }),
    [facets],
  );
  const displayIds = useMemo(
    () => sortRows(filterRows(rows, query, context), query).map((row) => row.id),
    [rows, query, context],
  );
  const totals = useMemo(() => scopeCounts(rows), [rows]);
  const needsSetup = query.scope === "mine" && userPlatforms.length === 0;
  const unknownProviders = query.scope === "mine" ? rows.filter((row) => row.providersUnknown).length : 0;
  const filters = activeFilterCount(query);
  const paused = filters > 0 || query.sort !== null || query.scope === "mine" ? { filters: filters + (query.scope === "mine" ? 1 : 0), order: query.sort !== null } : null;

  return (
    <div className="space-y-4">
      <WatchlistHeader
        query={query}
        onChange={setQuery}
        shown={needsSetup ? 0 : displayIds.length}
        rows={rows}
        scopeCounts={totals}
        userPlatforms={userPlatforms}
        facets={facets}
        names={names}
        context={context}
        count={count}
        savedViews={savedViews}
      />
      <WatchlistOfflineNote renderedAt={renderedAt} />
      {needsSetup && !editing?.isEditing ? (
        <MinePlatformsSetupCta />
      ) : (
        <>
          {editing?.isEditing ? null : <MissingStreamingDataNote count={unknownProviders} />}
          <WatchlistCartelera
            fichas={fichas}
            displayIds={displayIds}
            listId={listId}
            queue={queue}
            moveLists={moveLists}
            nightEnds={nightEnds}
            pinnedTitleId={pinnedTitleId}
            order={query}
            paused={paused}
            emptyState={
              <WatchlistEmpty
                copy={watchlistEmptyCopy(query, rows.length, names)}
                exits={watchlistExits(query, count, names)}
                onPick={setQuery}
              />
            }
          />
        </>
      )}
    </div>
  );
};
