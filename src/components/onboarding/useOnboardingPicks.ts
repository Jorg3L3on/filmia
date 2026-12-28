"use client";

import { useState } from "react";
import { addWatchlistPick, applyYearPicks, pickAllTimeFavorite, removeWatchlistPick } from "@/app/actions/onboarding";
import { flowTitleKey, type FlowTitle } from "@/components/onboarding/types";
import { actionErrorMessage } from "@/lib/action-answer";
import type { LibraryEntry, YearGridItem } from "@/lib/onboarding/load";
import { createPickSync, type PickSync } from "@/lib/onboarding/pick-sync";
import {
  EMPTY_YEAR_SELECTION,
  cycleYearPick,
  selectionFromLibrary,
  yearChanges,
  yearPickStateOf,
  type YearGridSelection,
  type YearPickState,
} from "@/lib/onboarding/year-grid";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY, toastPoster } from "@/lib/toast-alerts";

const inputOf = (title: Pick<FlowTitle, "tmdbId" | "kind" | "name" | "originalName" | "year" | "posterPath">) => ({
  tmdbId: title.tmdbId,
  kind: title.kind,
  name: title.name,
  originalName: title.originalName,
  year: title.year,
  posterPath: title.posterPath,
});

const sameTitle = (left: FlowTitle | null, right: FlowTitle | null) =>
  left === right || (left != null && right != null && flowTitleKey(left) === flowTitleKey(right));

const sameYear = (left: YearGridSelection, right: YearGridSelection) => yearChanges(left, right).length === 0;

const without = (current: ReadonlySet<string>, key: string) => new Set([...current].filter((item) => item !== key));

type Options = {
  favorite: FlowTitle | null;
  queue: FlowTitle[];
  library: LibraryEntry[];
  onAmbient: (ambient: string | null, posterPath: string | null) => void;
};

/** The three saves of the Bienvenida that can be tapped faster than the network answers. */
const createPicks = (
  { favorite, queue, library, onAmbient }: Options,
  set: {
    favorite: (title: FlowTitle | null) => void;
    favoriteBusy: (busy: boolean) => void;
    year: (selection: YearGridSelection) => void;
    queue: (update: (current: FlowTitle[]) => FlowTitle[]) => void;
    queueBusy: (update: (current: ReadonlySet<string>) => ReadonlySet<string>) => void;
  },
) => {
  const yearItems = new Map<number, YearGridItem>();
  const yearRefs = new Map<number, { titleId: string; createdByFlow: boolean }>();
  let yearStarted = false;

  const year: PickSync<YearGridSelection> = createPickSync({
    saved: EMPTY_YEAR_SELECTION,
    same: sameYear,
    send: async (saved, wanted) => {
      const changes = yearChanges(saved, wanted).flatMap((change) => {
        const item = yearItems.get(change.tmdbId);
        const ref = yearRefs.get(change.tmdbId);
        return item
          ? [{ ...inputOf(item), to: change.to, titleId: ref?.titleId ?? null, createdByFlow: ref?.createdByFlow ?? false }]
          : [];
      });
      const outcomes = await applyYearPicks(changes);
      for (const outcome of outcomes) {
        if (outcome.titleId) {
          yearRefs.set(outcome.tmdbId, {
            titleId: outcome.titleId,
            createdByFlow: outcome.created || (yearRefs.get(outcome.tmdbId)?.createdByFlow ?? false),
          });
        } else {
          yearRefs.delete(outcome.tmdbId);
        }
      }
      if (changes.some((change) => change.to !== "none" && !yearRefs.get(change.tmdbId))) {
        throw new Error("No se pudo guardar.");
      }
      return wanted;
    },
    onFailed: (saved, caught, wanted) => {
      const [change] = yearChanges(saved, wanted);
      set.year(saved);
      showActionError({
        title: TOAST_COPY.couldNotSave,
        description: actionErrorMessage(caught),
        poster: toastPoster(change ? yearItems.get(change.tmdbId)?.posterPath : null),
      });
    },
  });

  const favoriteSync = createPickSync<FlowTitle | null>({
    saved: favorite,
    same: sameTitle,
    send: async (saved, wanted) => {
      if (!wanted) {
        return saved;
      }
      const inYear: YearPickState = saved ? yearPickStateOf(year.wanted(), saved.tmdbId) : "none";
      const outcome = await pickAllTimeFavorite(
        inputOf(wanted),
        saved?.titleId
          ? {
              titleId: saved.titleId,
              // Also marked in «Lo mejor del año»: it stays there as it is.
              createdByFlow: saved.createdByFlow && inYear === "none",
              keepRating: inYear === "favorite",
            }
          : null,
      );
      if (!outcome.ok) {
        throw new Error(outcome.error);
      }
      onAmbient(outcome.ambient, wanted.posterPath);
      return { ...wanted, titleId: outcome.titleId, createdByFlow: outcome.created };
    },
    onSaved: (saved, settled) => {
      if (settled) {
        set.favorite(saved);
      }
    },
    onFailed: (saved, caught, wanted) => {
      set.favorite(saved);
      onAmbient(null, saved?.posterPath ?? null);
      showActionError({
        title: TOAST_COPY.couldNotSave,
        description: actionErrorMessage(caught),
        poster: toastPoster(wanted?.posterPath),
      });
    },
    onBusy: set.favoriteBusy,
  });

  const queueSyncs = new Map<string, PickSync<FlowTitle | null>>();
  const queueSync = (key: string) => {
    const known = queueSyncs.get(key);
    if (known) {
      return known;
    }
    const show = (title: FlowTitle | null) =>
      set.queue((current) => {
        const index = current.findIndex((item) => flowTitleKey(item) === key);
        if (!title) {
          return index < 0 ? current : current.filter((item) => flowTitleKey(item) !== key);
        }
        return index < 0 ? [...current, title] : current.map((item, at) => (at === index ? title : item));
      });
    const sync = createPickSync<FlowTitle | null>({
      saved: queue.find((title) => flowTitleKey(title) === key) ?? null,
      same: sameTitle,
      send: async (saved, wanted) => {
        if (!wanted) {
          if (saved?.titleId) {
            await removeWatchlistPick(saved.titleId, saved.createdByFlow);
          }
          return null;
        }
        const outcome = await addWatchlistPick(inputOf(wanted));
        if (!outcome.ok) {
          throw new Error(outcome.error);
        }
        return { ...wanted, titleId: outcome.titleId, createdByFlow: outcome.created };
      },
      onSaved: (saved, settled, before) => {
        if (!settled) {
          return;
        }
        show(saved);
        showToast({
          title: saved ? TOAST_COPY.addedWatchlist : TOAST_COPY.removedWatchlist,
          poster: toastPoster((saved ?? before)?.posterPath),
        });
      },
      onFailed: (saved, caught, wanted) => {
        show(saved);
        showActionError({
          title: wanted ? TOAST_COPY.couldNotSave : TOAST_COPY.couldNotRemove,
          description: actionErrorMessage(caught),
          poster: toastPoster((wanted ?? saved)?.posterPath),
        });
      },
      onBusy: (busy) => set.queueBusy((current) => (busy ? new Set([...current, key]) : without(current, key))),
    });
    queueSyncs.set(key, sync);
    return sync;
  };

  return {
    pickFavorite: (title: FlowTitle) => {
      set.favorite(title);
      favoriteSync.want(title);
    },
    /** The grid arrived: what the account already holds of it. Only the first time. */
    startYear: (tmdbIds: number[]) => {
      if (yearStarted) {
        return;
      }
      yearStarted = true;
      for (const entry of library) {
        if (tmdbIds.includes(entry.tmdbId)) {
          // While the Bienvenida is open every title of the account came from it, so taking a mark
          // off also takes off what was saved. The favourite of all time is not this step's to undo.
          yearRefs.set(entry.tmdbId, { titleId: entry.titleId, createdByFlow: !entry.inFavoritas });
        }
      }
      const saved = selectionFromLibrary(library, tmdbIds);
      year.start(saved);
      set.year(saved);
    },
    tapYear: (item: YearGridItem): YearPickState => {
      yearItems.set(item.tmdbId, item);
      const { selection } = cycleYearPick(year.wanted(), item.tmdbId);
      set.year(selection);
      year.want(selection);
      return yearPickStateOf(selection, item.tmdbId);
    },
    /** The old crown of a resumed grid was never tapped here: its data comes from the grid. */
    knowYear: (items: readonly YearGridItem[]) => items.forEach((item) => yearItems.set(item.tmdbId, item)),
    toggleQueue: (title: FlowTitle) => {
      const key = flowTitleKey(title);
      const sync = queueSync(key);
      const next = sync.wanted() ? null : title;
      set.queue((current) => {
        const rest = current.filter((item) => flowTitleKey(item) !== key);
        return next ? [...rest, next] : rest;
      });
      sync.want(next);
    },
    /** Everything tapped is saved (or given back): what comes next can count on it. */
    idle: async () => {
      await Promise.all([year.idle(), favoriteSync.idle(), ...[...queueSyncs.values()].map((sync) => sync.idle())]);
    },
  };
};

export type OnboardingPicks = ReturnType<typeof createPicks>;

export const useOnboardingPicks = (options: Options) => {
  const [favorite, setFavorite] = useState(options.favorite);
  const [isSavingFavorite, setIsSavingFavorite] = useState(false);
  const [yearSelection, setYearSelection] = useState<YearGridSelection | null>(null);
  const [queue, setQueue] = useState(options.queue);
  const [savingQueue, setSavingQueue] = useState<ReadonlySet<string>>(() => new Set());
  const [picks] = useState(() =>
    createPicks(options, {
      favorite: setFavorite,
      favoriteBusy: setIsSavingFavorite,
      year: setYearSelection,
      queue: setQueue,
      queueBusy: setSavingQueue,
    }),
  );
  return { picks, favorite, isSavingFavorite, yearSelection, queue, savingQueue };
};
