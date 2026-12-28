"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveTmdbTitleInLists } from "@/app/actions/lists";
import { addTitleFromTmdb } from "@/app/actions/titles";
import { pinTonightFromSearch } from "@/app/actions/tonight";
import { removeFromWatchlistById } from "@/app/actions/watchlist";
import type { SearchAddDestination, SearchPendingAction } from "@/components/tmdb-search/search-actions";
import { answerOr } from "@/lib/action-answer";
import { pulseNav } from "@/lib/fly-to-nav";
import {
  diffListSelection,
  listSelectionToast,
  type SelectableList,
} from "@/lib/list-selection";
import type { UserTmdbEntry } from "@/lib/queries";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import { showToast, type ToastPayload } from "@/lib/toast";
import { showActionError, TOAST_COPY, toastPoster, toastWithPoster } from "@/lib/toast-alerts";
import {
  lookupTmdbCatalogEntry,
  tmdbCatalogKey,
  toTmdbCatalogMap,
} from "@/lib/tmdb-search-catalog";

/** «Ver en Inicio»: Para ti, where the pinned card leads. */
const TONIGHT_PIN_HREF = "/";

/** A title new to the user's catalog says where it went (#104 ítem 9). */
const savedInFilmiaCopy = (name: string, created: boolean) =>
  created ? `${name} · se guarda en tu Filmia` : name;

export type UseTmdbTitleActionsArgs = {
  existing: UserTmdbEntry[];
  /** «Vi esto» logs on this day (Diario mode); null = today. */
  watchedDate?: string | null;
  /** Every list of the user (diarias + propias), for «Agregar a lista». */
  lists?: SelectableList[];
  /** titleId → list ids, so the picker starts on what is already saved. */
  memberships?: Record<string, string[]>;
  /** Title pinned for tonight when the page loaded («Ver esta noche»). */
  pinnedTitleId?: string | null;
  /** Buscar shows a failed save inline too. */
  onError?: (message: string | null) => void;
  /** Replaces the «En Quiero ver» toast for this result (Cine: the premiere day it will warn about). */
  watchlistToast?: (result: TmdbCatalogResult) => Promise<ToastPayload | null> | ToastPayload | null;
};

/**
 * What a TMDB film can have done to it without opening its ficha — Quiero ver, Vi esto,
 * Ver esta noche, Agregar a lista — with the optimistic «where it lives in your Filmia» state.
 * Buscar's results and Cine's posters share it (FIL-I8, FIL-I17-4).
 */
export const useTmdbTitleActions = ({
  existing,
  watchedDate = null,
  lists = [],
  memberships = {},
  pinnedTitleId: initialPinnedTitleId = null,
  onError,
  watchlistToast,
}: UseTmdbTitleActionsArgs) => {
  const router = useRouter();
  const [catalog, setCatalog] = useState(() => toTmdbCatalogMap(existing));
  const [listIndex, setListIndex] = useState(memberships);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<SearchPendingAction | null>(null);
  const [listsError, setListsError] = useState<string | null>(null);
  const [pinnedTitleId, setPinnedTitleId] = useState(initialPinnedTitleId);
  /** Result key pinned during this visit: only a fresh pin gets the moon pop. */
  const [justPinnedKey, setJustPinnedKey] = useState<string | null>(null);
  const [tonightError, setTonightError] = useState<string | null>(null);
  const [isAdding, startAdd] = useTransition();

  /** The lists a result is already in, so «Agregar a lista» starts from them. */
  const listIdsFor = (result: TmdbCatalogResult) => {
    const local = lookupTmdbCatalogEntry(catalog, result.tmdbId, result.kind);
    if (!local || local.titleId.startsWith("pending:")) {
      return [];
    }
    return listIndex[local.titleId] ?? [];
  };

  const upsertLocal = (
    result: TmdbCatalogResult,
    titleId: string,
    next: { inWatchlist: boolean; watched: boolean },
  ) => {
    setCatalog((current) => {
      const nextMap = new Map(current);
      const entry = { titleId, inWatchlist: next.inWatchlist, watched: next.watched };
      nextMap.set(tmdbCatalogKey(result.tmdbId, result.kind), entry);
      nextMap.set(String(result.tmdbId), entry);
      return nextMap;
    });
  };

  const watchlistId = lists.find((list) => list.slug === "watchlist")?.id ?? null;

  /** «Agregar a lista» opens with Quiero ver ticked, or not, as it was just left. */
  const tickWatchlist = (titleId: string, ticked: boolean) => {
    if (!watchlistId) {
      return;
    }
    setListIndex((current) => {
      const others = (current[titleId] ?? []).filter((id) => id !== watchlistId);
      return { ...current, [titleId]: ticked ? [watchlistId, ...others] : others };
    });
  };

  const removeLocal = (result: TmdbCatalogResult) => {
    setCatalog((current) => {
      const next = new Map(current);
      next.delete(tmdbCatalogKey(result.tmdbId, result.kind));
      next.delete(String(result.tmdbId));
      return next;
    });
  };

  const handleAdd = (result: TmdbCatalogResult, destination: SearchAddDestination) => {
    const key = tmdbCatalogKey(result.tmdbId, result.kind);
    const optimisticId = `pending:${key}`;
    const previous = lookupTmdbCatalogEntry(catalog, result.tmdbId, result.kind);
    onError?.(null);
    setPendingKey(key);
    setPendingAction(destination);
    upsertLocal(result, previous?.titleId ?? optimisticId, {
      inWatchlist: destination === "watchlist" || Boolean(previous?.inWatchlist),
      watched: destination === "watched" || Boolean(previous?.watched),
    });
    startAdd(async () => {
      const outcome = await answerOr(() => addTitleFromTmdb({
        tmdbId: result.tmdbId,
        kind: result.kind,
        name: result.name,
        originalName: result.originalName,
        year: result.year,
        posterPath: result.posterPath,
        destination,
        addToWatchlist: destination === "watchlist",
        watchedAt: destination === "watched" ? watchedDate : null,
      }), (error) => ({ ok: false as const, error }));
      setPendingKey(null);
      setPendingAction(null);

      if (!outcome.ok) {
        if (previous) {
          upsertLocal(result, previous.titleId, previous);
        } else {
          removeLocal(result);
        }
        onError?.(outcome.error);
        showActionError({
          title: TOAST_COPY.couldNotSave,
          description: outcome.error,
          poster: toastPoster(result.posterPath),
        });
        return;
      }

      upsertLocal(result, outcome.titleId, {
        inWatchlist: outcome.addedToWatchlist || destination === "watchlist",
        watched: outcome.markedWatched || destination === "watched",
      });
      if (destination === "watchlist") {
        tickWatchlist(outcome.titleId, true);
      }
      const description = savedInFilmiaCopy(result.name, outcome.created);
      const poster = toastPoster(result.posterPath);
      const custom = destination === "watchlist" && watchlistToast ? await watchlistToast(result) : null;
      showToast(
        custom
          ? toastWithPoster(custom, poster)
          : destination === "watchlist"
            ? { title: TOAST_COPY.addedWatchlist, description, poster }
            : { title: TOAST_COPY.markedSeen, description, poster },
      );
    });
  };

  /** «Quiero ver» tapped again: out of the list at once, back in if the save fails. */
  const handleRemoveWatchlist = (result: TmdbCatalogResult) => {
    const previous = lookupTmdbCatalogEntry(catalog, result.tmdbId, result.kind);
    if (!previous || previous.titleId.startsWith("pending:")) {
      return;
    }
    setPendingKey(tmdbCatalogKey(result.tmdbId, result.kind));
    setPendingAction("watchlist");
    upsertLocal(result, previous.titleId, { inWatchlist: false, watched: previous.watched });
    startAdd(async () => {
      const removed = await removeFromWatchlistById(previous.titleId).then(
        () => true,
        () => false,
      );
      setPendingKey(null);
      setPendingAction(null);
      const poster = toastPoster(result.posterPath);
      if (!removed) {
        upsertLocal(result, previous.titleId, previous);
        showActionError({ title: TOAST_COPY.couldNotSave, description: "Intenta de nuevo.", poster });
        return;
      }
      tickWatchlist(previous.titleId, false);
      showToast({ title: TOAST_COPY.removedWatchlist, description: result.name, poster });
    });
  };

  /**
   * «Ver esta noche»: into Quiero ver if needed, then first in Para ti. The
   * toast confirms and offers Hoy instead of navigating.
   */
  const handlePinTonight = (result: TmdbCatalogResult) => {
    const key = tmdbCatalogKey(result.tmdbId, result.kind);
    setTonightError(null);
    setPendingKey(key);
    setPendingAction("tonight");
    startAdd(async () => {
      const outcome = await answerOr(() => pinTonightFromSearch({
        tmdbId: result.tmdbId,
        kind: result.kind,
        name: result.name,
        originalName: result.originalName,
        year: result.year,
        posterPath: result.posterPath,
      }), (error) => ({ ok: false as const, error }));
      setPendingKey(null);
      setPendingAction(null);

      if (!outcome.ok) {
        setTonightError(outcome.error);
        showActionError({
          title: TOAST_COPY.couldNotReserve,
          description: outcome.error,
          poster: toastPoster(result.posterPath),
        });
        return;
      }

      const previous = lookupTmdbCatalogEntry(catalog, result.tmdbId, result.kind);
      upsertLocal(result, outcome.titleId, {
        inWatchlist: true,
        watched: Boolean(previous?.watched),
      });
      tickWatchlist(outcome.titleId, true);
      setPinnedTitleId(outcome.titleId);
      setJustPinnedKey(key);
      pulseNav("today");
      showToast({
        title: TOAST_COPY.reservedTonight,
        description: savedInFilmiaCopy(result.name, outcome.created),
        poster: toastPoster(result.posterPath),
        action: { label: "Ver en Inicio", onClick: () => router.push(TONIGHT_PIN_HREF) },
      });
    });
  };

  /** «Agregar a lista»: upsert if needed, then apply the picked lists. Resolves `true` on success. */
  const handleSaveLists = (
    result: TmdbCatalogResult,
    initialIds: string[],
    selectedIds: string[],
  ) =>
    new Promise<boolean>((resolve) => {
      const diff = diffListSelection(initialIds, selectedIds);
      if (!diff.changed) {
        resolve(true);
        return;
      }

      const key = tmdbCatalogKey(result.tmdbId, result.kind);
      setListsError(null);
      setPendingKey(key);
      setPendingAction("lists");
      startAdd(async () => {
        const outcome = await answerOr(() => saveTmdbTitleInLists({
          tmdb: {
            tmdbId: result.tmdbId,
            kind: result.kind,
            name: result.name,
            originalName: result.originalName,
            year: result.year,
            posterPath: result.posterPath,
          },
          add: diff.add,
          remove: diff.remove,
        }), (error) => ({ ok: false as const, error }));
        setPendingKey(null);
        setPendingAction(null);

        if (!outcome.ok) {
          setListsError(outcome.error);
          showActionError({
            title: TOAST_COPY.couldNotSave,
            description: outcome.error,
            poster: toastPoster(result.posterPath),
          });
          resolve(false);
          return;
        }

        const previous = lookupTmdbCatalogEntry(catalog, result.tmdbId, result.kind);
        setListIndex((current) => ({ ...current, [outcome.titleId]: selectedIds }));
        upsertLocal(result, outcome.titleId, {
          inWatchlist: watchlistId ? selectedIds.includes(watchlistId) : Boolean(previous?.inWatchlist),
          watched: Boolean(previous?.watched),
        });
        showToast({
          ...listSelectionToast(lists, diff, savedInFilmiaCopy(result.name, outcome.created)),
          poster: toastPoster(result.posterPath),
        });
        resolve(true);
      });
    });

  return {
    catalog,
    pendingKey,
    pendingAction,
    isAdding,
    listIdsFor,
    listsError,
    pinnedTitleId,
    justPinnedKey,
    tonightError,
    handleAdd,
    handleRemoveWatchlist,
    handleSaveLists,
    handlePinTonight,
  };
};
