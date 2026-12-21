"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { saveTmdbTitleInLists } from "@/app/actions/lists";
import { markTmdbTitleWatched, rateTmdbTitle } from "@/app/actions/title-preview";
import { pinTonightFromFicha, pinTonightFromSearch } from "@/app/actions/tonight";
import { addTitleFromTmdb, setTitleRating } from "@/app/actions/titles";
import {
  addToWatchlistById,
  clearTitleWatched,
  markTitleWatched,
  removeFromWatchlistById,
  restoreTitleWatched,
} from "@/app/actions/watchlist";
import { MarkWatchedSheet } from "@/components/MarkWatchedSheet";
import { RatingSheet } from "@/components/RatingSheet";
import { SearchListPicker } from "@/components/tmdb-search/SearchListPicker";
import type { Platform } from "@/db/enums";
import { cn } from "@/lib/cn";
import { formatStarScore } from "@/lib/labels";
import { WATCHLIST_SAVE_LABEL } from "@/lib/mark-seen";
import type { SelectableList } from "@/lib/list-selection";
import { useSpringFeedback } from "@/lib/motion";
import type { AddTitleFromTmdbInput } from "@/lib/add-title-from-tmdb";
import { handoffKey, writeFichaHandoff } from "@/lib/ficha-handoff";
import { clearAfterPendingSave, PendingSaveError, showDiaryRemovedToast } from "@/lib/diary-undo";
import { diaryDayLabel, diaryMonthHref, type DiaryLog } from "@/lib/title-preview";
import { showToast } from "@/lib/toast";
import {
  addedToLists,
  retryAfterRevert,
  showActionError,
  TOAST_COPY,
  toastPoster,
} from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";
import { useStickyOptimistic } from "@/lib/use-optimistic-action";
import { showDiaryToast } from "@/lib/quick-rate-toast";
import { fichaButtonColors } from "@/lib/ficha-button-colors";

const HOY_PARA_TI_HREF = "/";

/** The film as the ficha preview knows it: enough to create the user's Title. */
export type FichaTmdbSnapshot = Pick<
  AddTitleFromTmdbInput,
  "tmdbId" | "kind" | "name" | "originalName" | "year" | "posterPath"
>;

type TitleFichaActionsProps = {
  /**
   * The user's Title. Null on a ficha preview (FIL-I8): every action first
   * creates the Title from `snapshot`; the ficha stays on screen.
   */
  titleId: string | null;
  snapshot?: FichaTmdbSnapshot;
  /** Diario mode (Buscar from the calendar): the primary logs a viewing on that day. */
  diaryLog?: DiaryLog | null;
  titleName: string;
  watched: boolean;
  /** Calendar day `YYYY-MM-DD` already on the entry. Deshacer puts this date back. */
  watchedAt?: string | null;
  /** FIL-I50: watched in a game, without a diary day; Deshacer puts it back undated. */
  watchedUndated?: boolean;
  inWatchlist: boolean;
  /** Saved lists (Quiero ver excluded). */
  listCount: number;
  rating: number | null;
  review: string | null;
  /** Saved «Dónde la vi»; prefills the Marqué visto sheet. */
  platform: Platform | null;
  /** This title is tonight's pin right now. */
  pinnedTonight: boolean;
  /** A premiere not yet in cinemas (UX-03): only Quiero ver and Lista until it opens. */
  prerelease?: boolean;
  posterPath?: string | null;
  /** Catalog.posterAmbient («r g b»): «Ver esta noche» takes the poster's two colors (FIL-I46-2). */
  posterAmbient?: string | null;
  /** The user's lists panel; a preview passes `previewLists` instead (nothing is written until confirmed). */
  listsPanel?: ReactNode;
  previewLists?: SelectableList[];
};

type ActionState = {
  watched: boolean;
  inWatchlist: boolean;
  rating: number | null;
  review: string | null;
  pinned: boolean;
};

const sameActionState = (left: ActionState, right: ActionState) =>
  left.watched === right.watched &&
  left.inWatchlist === right.inWatchlist &&
  left.rating === right.rating &&
  left.review === right.review &&
  left.pinned === right.pinned;

const groupItemClass = (active: boolean) =>
  cn(
    "ficha-action ficha-circle liquid-glass press-scale relative flex size-12 shrink-0 items-center justify-center rounded-full transition-[color,background-color,opacity] duration-[var(--duration-hover)] ease-[var(--ease-out)]",
    focusRing,
    active ? undefined : "text-paper/80 hover:text-paper",
  );

/**
 * Ficha actions, dirección A: «Ver esta noche» is the one primary (the moon of
 * FIL-I3-4; it adds to Quiero ver when needed and pins), then one glass group
 * with Quiero ver · Vi esto · Nota · Lista and their sheets. Hidden «Ver esta
 * noche» once the title is watched.
 */
export const TitleFichaActions = ({
  titleId,
  snapshot,
  diaryLog = null,
  titleName,
  watched,
  watchedAt = null,
  watchedUndated = false,
  inWatchlist,
  listCount,
  rating,
  review,
  platform,
  pinnedTonight,
  prerelease = false,
  posterPath = null,
  posterAmbient = null,
  listsPanel,
  previewLists = [],
}: TitleFichaActionsProps) => {
  const poster = toastPoster(posterPath ?? snapshot?.posterPath);
  const router = useRouter();
  const listsPanelId = useId();
  const [listsOpen, setListsOpen] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [seenOpen, setSeenOpen] = useState(false);
  const [seenOptimistic, setSeenOptimistic] = useState(false);
  const [savedDate, setSavedDate] = useState<string | null>(null);
  const pendingSaveRef = useRef<Promise<unknown> | null>(null);
  const [diaryHold, setDiaryHold] = useState<null | "removed" | "restoring">(null);
  const [seenWatched, setSeenWatched] = useState(watched);
  if (watched !== seenWatched) {
    setSeenWatched(watched);
    if (diaryHold === "removed" && !watched) {
      setDiaryHold(null);
    } else if (diaryHold === "restoring" && watched) {
      setDiaryHold(null);
    }
  }
  const [justPinned, setJustPinned] = useState(false);
  // «Vi esto» saved: the stub tears off the button once (FIL-I46-2).
  const [tearKey, setTearKey] = useState(0);
  const [isPinning, setPinning] = useState(false);
  const [pendingAction, setPendingAction] = useState<"rating" | "watchlist" | null>(null);
  const { value: state, error, run } = useStickyOptimistic(
    { watched, inWatchlist, rating, review, pinned: pinnedTonight },
    sameActionState,
  );
  const watchedSpring = useSpringFeedback();
  const tonightColors = fichaButtonColors(posterAmbient);
  const ratingSpring = useSpringFeedback();
  const watchlistSpring = useSpringFeedback();
  const [isLogging, setLogging] = useState(false);
  const [listsError, setListsError] = useState<string | null>(null);
  const [isSavingLists, setSavingLists] = useState(false);

  // Preview: the Title the first action created. The ficha stays on screen (FIL-I30-5).
  const [createdTitleId, setCreatedTitleId] = useState<string | null>(null);
  const ownedTitleId = titleId ?? createdTitleId;

  /**
   * Preview: the Title now exists, so the next actions act on it. No navigation:
   * swapping to `/titulos/{id}` re-rendered the whole ficha (its skeletons, scroll
   * back to the top). The preview URL already opens that ficha on a reload or «atrás».
   */
  const becomeOwned = (newTitleId: string, learned: { inWatchlist?: boolean; watched?: boolean } = {}) => {
    setCreatedTitleId(newTitleId);
    if (snapshot) {
      writeFichaHandoff(handoffKey(snapshot.kind, snapshot.tmdbId), {
        titleId: newTitleId,
        inWatchlist: Boolean(learned.inWatchlist),
        watched: Boolean(learned.watched),
      });
    }
  };

  const previewSnapshot = () => {
    if (!snapshot) {
      throw new Error("Falta la película.");
    }
    return snapshot;
  };

  const displayedWatched =
    diaryHold === "restoring" || (diaryHold !== "removed" && (state.watched || seenOptimistic));
  // Before the premiere (UX-03) there is nothing to watch tonight, mark or rate: Quiero ver leads.
  const beforeRelease = prerelease && !diaryLog && !displayedWatched && state.rating == null;

  const handlePin = () => {
    if (state.pinned || isPinning) {
      return;
    }
    setPinning(true);
    setJustPinned(true);
    run({ ...state, pinned: true, inWatchlist: true }, async () => {
      try {
        if (ownedTitleId == null) {
          const result = await pinTonightFromSearch(previewSnapshot());
          if (!result.ok) {
            throw new Error(result.error);
          }
          showToast({
            title: TOAST_COPY.reservedTonight,
            description: `${titleName} · también en Quiero ver`,
            poster,
            action: { label: "Ver en Inicio", onClick: () => router.push(HOY_PARA_TI_HREF) },
          });
          becomeOwned(result.titleId, { inWatchlist: true });
          return;
        }
        const result = await pinTonightFromFicha(ownedTitleId);
        if (!result.ok) {
          throw new Error(result.error);
        }
        showToast({
          title: TOAST_COPY.reservedTonight,
          description: result.addedToWatchlist ? `${titleName} · también en Quiero ver` : titleName,
          poster,
          action: { label: "Ver en Inicio", onClick: () => router.push(HOY_PARA_TI_HREF) },
        });
      } finally {
        setPinning(false);
      }
    });
  };

  const handleToggleWatchlist = (explicit?: boolean) => {
    // aria-disabled, not disabled, while it saves: a disabled button drops focus to <body> (UX-12).
    if (pendingAction === "watchlist") {
      return;
    }
    const next = explicit ?? !state.inWatchlist;
    setPendingAction("watchlist");
    watchlistSpring.trigger();
    showToast({
      title: next ? TOAST_COPY.addedWatchlist : TOAST_COPY.removedWatchlist,
      description: titleName,
      poster,
      action: { label: "Deshacer", onClick: () => handleToggleWatchlist(!next) },
    });
    run({ ...state, inWatchlist: next }, async () => {
      try {
        if (ownedTitleId == null) {
          const result = await addTitleFromTmdb({
            ...previewSnapshot(),
            destination: "watchlist",
            addToWatchlist: true,
          });
          if (!result.ok) {
            throw new Error(result.error);
          }
          becomeOwned(result.titleId, { inWatchlist: true });
        } else if (next) {
          await addToWatchlistById(ownedTitleId);
        } else {
          await removeFromWatchlistById(ownedTitleId);
        }
      } finally {
        setPendingAction(null);
      }
    });
  };

  const handleToggleWatched = () => {
    if (diaryHold === "restoring") {
      return;
    }
    if (!displayedWatched) {
      setSeenOpen(true);
      return;
    }
    const isoDate = watchedAt || savedDate;
    if (ownedTitleId == null || !isoDate) {
      showToast({
        title: TOAST_COPY.stillRemoving,
        description: TOAST_COPY.stillRemovingDetail,
        variant: "error",
        poster,
      });
      return;
    }
    const id = ownedTitleId;
    const pendingSave = pendingSaveRef.current;
    setSeenOptimistic(false);
    setDiaryHold("removed");
    watchedSpring.trigger();
    const clear = clearAfterPendingSave(pendingSave, () => clearTitleWatched(id));
    showDiaryRemovedToast({
      clear,
      restore: () => restoreTitleWatched(id, isoDate, watchedUndated && isoDate === watchedAt),
      onUndo: () => setDiaryHold("restoring"),
      onUndoFailed: () => setDiaryHold(null),
      poster,
    });
    void clear.catch((caught) => {
      setDiaryHold(null);
      if (caught instanceof PendingSaveError) {
        setSeenOptimistic(false);
        return;
      }
      setSeenOptimistic(true);
      const message = caught instanceof Error ? caught.message : "No se pudo quitar.";
      showActionError({
        title: TOAST_COPY.couldNotRemove,
        description: message,
        poster,
        retry: () =>
          retryAfterRevert(
            () => {
              setSeenOptimistic(false);
              setDiaryHold("removed");
            },
            () => {
              setDiaryHold(null);
              setSeenOptimistic(true);
            },
            async () => {
              await clearTitleWatched(id);
              showDiaryRemovedToast({
                clear: Promise.resolve(),
                restore: () => restoreTitleWatched(id, isoDate, watchedUndated && isoDate === watchedAt),
                onUndo: () => setDiaryHold("restoring"),
                onUndoFailed: () => setDiaryHold(null),
                poster,
              });
            },
          ),
      });
    });
  };

  const handleSaveRating = (next: { rating: number | null; review: string }, undoing = false) => {
    const before = { rating: state.rating, review: state.review ?? "" };
    setPendingAction("rating");
    setRatingOpen(false);
    showToast({
      title: TOAST_COPY.ratingSaved,
      description: titleName,
      poster,
      action: undoing ? undefined : { label: "Deshacer", onClick: () => handleSaveRating(before, true) },
    });
    run({ ...state, rating: next.rating, review: next.review || null }, async () => {
      try {
        const formData = new FormData();
        if (next.rating != null) {
          formData.set("rating", String(next.rating));
        }
        formData.set("review", next.review);
        if (ownedTitleId == null) {
          // Nothing to keep: no Title for an empty nota.
          if (next.rating == null && !next.review) {
            return;
          }
          const result = await rateTmdbTitle(previewSnapshot(), formData);
          if (!result.ok) {
            throw new Error(result.error);
          }
          becomeOwned(result.titleId);
          return;
        }
        await setTitleRating(ownedTitleId, formData);
      } finally {
        setPendingAction(null);
      }
    });
  };

  /** Preview «Lista»: the Title is born in the confirmed lists. */
  const handleConfirmPreviewLists = async (selectedIds: string[]) => {
    if (selectedIds.length === 0) {
      setListsOpen(false);
      return;
    }
    setListsError(null);
    setSavingLists(true);
    try {
      const result = await saveTmdbTitleInLists({ tmdb: previewSnapshot(), add: selectedIds });
      if (!result.ok) {
        setListsError(result.error);
        return;
      }
      showToast({
        title: addedToLists(selectedIds.length),
        description: titleName,
        poster,
      });
      becomeOwned(result.titleId);
    } finally {
      setSavingLists(false);
    }
  };

  /** Diario mode: log the viewing on the calendar's day and go back to that month. */
  const handleLogDiary = () => {
    if (!diaryLog || isLogging) {
      return;
    }
    setLogging(true);
    const dayLabel = diaryDayLabel(diaryLog.date);
    const rated = state.rating != null;
    run({ ...state, watched: true, inWatchlist: false }, async () => {
      try {
        let loggedId = ownedTitleId;
        if (loggedId == null) {
          const result = await addTitleFromTmdb({
            ...previewSnapshot(),
            destination: "watched",
            watchedAt: diaryLog.date,
          });
          if (!result.ok) {
            throw new Error(result.error);
          }
          loggedId = result.titleId;
          const film = previewSnapshot();
          writeFichaHandoff(handoffKey(film.kind, film.tmdbId), {
            titleId: result.titleId,
            inWatchlist: false,
            watched: true,
          });
        } else {
          const formData = new FormData();
          if (diaryLog.date) {
            formData.set("watchedAt", diaryLog.date);
          }
          await markTitleWatched(loggedId, formData);
        }
        showDiaryToast({
          titleId: loggedId,
          description: `${titleName} · ${dayLabel}`,
          poster,
          rated,
        });
        router.push(diaryMonthHref(diaryLog.date));
      } finally {
        setLogging(false);
      }
    });
  };

  return (
    <div
      className="ficha-actions-a ficha-enter space-y-3 sm:flex sm:flex-wrap sm:items-center sm:gap-3 sm:space-y-0"
      style={{ "--i": 5 } as CSSProperties}
    >
      {diaryLog ? (
        <button
          type="button"
          onClick={handleLogDiary}
          disabled={isLogging}
          aria-busy={isLogging || undefined}
          className={cn(
            "press-scale relative flex h-[3.25rem] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-success px-5 text-base font-semibold text-ink disabled:opacity-70 sm:w-auto sm:px-7",
            focusRing,
          )}
        >
          <CheckIcon />
          {isLogging ? "Anotando…" : `Registrar vista · ${diaryDayLabel(diaryLog.date)}`}
        </button>
      ) : displayedWatched ? null : beforeRelease ? (
        <button
          type="button"
          onClick={() => handleToggleWatchlist()}
          aria-disabled={pendingAction === "watchlist" || undefined}
          aria-pressed={state.inWatchlist}
          className={cn(
            "press-scale relative flex h-[3.25rem] w-full items-center justify-center gap-2 overflow-hidden rounded-full px-5 text-base font-semibold sm:w-auto sm:px-7",
            state.inWatchlist ? "bg-accent/14 text-accent-hover" : "bg-accent text-ink",
            watchlistSpring.className,
            focusRing,
          )}
        >
          <BookmarkIcon filled={state.inWatchlist} />
          {state.inWatchlist ? "En Quiero ver" : "Quiero ver"}
        </button>
      ) : state.pinned ? (
        <Link
          href={HOY_PARA_TI_HREF}
          aria-label="Fijada para esta noche. Ver en Inicio"
          className={cn(
            "ficha-tonight is-done liquid-glass liquid-glass-pill liquid-glass-pill-aura press-scale relative flex h-[3.25rem] w-full items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold text-paper sm:w-auto sm:px-7",
            focusRing,
          )}
        >
          {justPinned ? <ClapperSnap /> : null}
          <span key="full" className={cn("inline-flex text-accent", justPinned && "spring-pop")}>
            <MoonIcon filled />
          </span>
          <span className="whitespace-nowrap">Fijada para esta noche</span>
          {/* The whole bar opens Hoy; the hint only where it fits on one line. */}
          <span className="whitespace-nowrap text-accent max-[359px]:hidden">· Ver en Inicio</span>
        </Link>
      ) : (
        <button
          type="button"
          onClick={handlePin}
          disabled={isPinning}
          aria-busy={isPinning || undefined}
          data-poster-colors={tonightColors ? "" : undefined}
          style={
            tonightColors
              ? ({
                  backgroundImage: `linear-gradient(100deg, ${tonightColors.from}, ${tonightColors.to})`,
                  "--tonight-glow": tonightColors.to,
                } as CSSProperties)
              : undefined
          }
          className={cn(
            "ficha-tonight tonight-pin press-scale relative flex h-[3.25rem] w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full bg-accent px-5 text-base font-semibold text-ink disabled:opacity-70 max-sm:w-auto max-sm:px-3 max-sm:min-w-0 max-sm:flex-1 sm:w-auto sm:px-7",
            focusRing,
          )}
        >
          <MoonIcon filled={false} />
          {isPinning ? "Reservando…" : (<><span className="max-sm:hidden">Ver esta noche</span><span className="sm:hidden">Esta noche</span></>)}
        </button>
      )}

      <div
        role="group"
        aria-label="Acciones del título"
        className={cn(
          "ficha-circles flex items-center gap-2",
        )}
      >
        {beforeRelease ? null : (
          <button
            type="button"
            onClick={() => handleToggleWatchlist()}
            aria-disabled={pendingAction === "watchlist" || undefined}
            aria-pressed={state.inWatchlist}
            aria-label={state.inWatchlist ? "En Quiero ver. Quitar" : "Agregar a Quiero ver"}
            className={cn(
              groupItemClass(state.inWatchlist),
              watchlistSpring.className,
              state.inWatchlist && "text-accent",
            )}
          >
            <BookmarkIcon filled={state.inWatchlist} />
          </button>
        )}

        {diaryLog || beforeRelease ? null : (
          <button
            type="button"
            onClick={handleToggleWatched}
            aria-disabled={diaryHold === "restoring" || undefined}
            aria-pressed={displayedWatched}
            aria-label={displayedWatched ? "Quitar de visto" : "Marcar como visto"}
            className={cn(
              groupItemClass(displayedWatched),
              "spring-fill",
              watchedSpring.className,
              displayedWatched && "text-success",
            )}
          >
            {displayedWatched ? <CheckIcon /> : <EyeIcon />}
            {tearKey > 0 ? <StubTear key={tearKey} /> : null}
          </button>
        )}

        {beforeRelease ? null : (
          <button
            type="button"
            onClick={() => {
              ratingSpring.trigger();
              setRatingOpen(true);
            }}
            aria-expanded={ratingOpen}
            aria-label={state.rating != null ? `Tu calificación: ${formatStarScore(state.rating)}. Cambiar` : "Calificar"}
            className={cn(groupItemClass(state.rating != null), ratingSpring.className, state.rating != null && "text-star")}
          >
            {state.rating != null ? (
              <span className="text-[15px] font-bold tabular-nums">{formatStarScore(state.rating)}</span>
            ) : (
              <StarIcon filled={false} />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setListsOpen((current) => !current)}
          aria-expanded={listsOpen}
          aria-controls={listsPanelId}
          aria-label={listCount > 0 ? `En ${listCount} ${listCount === 1 ? "lista" : "listas"}` : "Agregar a una lista"}
          className={cn(groupItemClass(listsOpen), (listsOpen || listCount > 0) && "text-accent")}
        >
          <ListIcon />
          {listCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold leading-4 text-ink" aria-hidden="true">
              {listCount}
            </span>
          ) : null}
        </button>
      </div>

      {error ? (
        <p role="alert" className="text-center text-sm text-danger sm:basis-full sm:text-left">
          {error}
        </p>
      ) : null}

      {listsOpen ? (
        <div id={listsPanelId} className="sm:basis-full">
          {titleId == null ? (
            <div className="ficha-action-group rounded-[1.375rem] p-4">
              <SearchListPicker
                lists={previewLists}
                initialIds={[]}
                pending={isSavingLists}
                error={listsError}
                onCancel={() => setListsOpen(false)}
                onConfirm={(ids) => void handleConfirmPreviewLists(ids)}
              />
            </div>
          ) : (
            listsPanel
          )}
        </div>
      ) : null}

      <MarkWatchedSheet
        open={seenOpen}
        titleId={ownedTitleId ?? `preview:${snapshot?.kind}:${snapshot?.tmdbId}`}
        titleName={titleName}
        rating={state.rating}
        review={state.review}
        platform={platform}
        posterPath={posterPath ?? snapshot?.posterPath}
        saveLabel={state.inWatchlist ? WATCHLIST_SAVE_LABEL : "Guardar en el diario"}
        onClose={() => setSeenOpen(false)}
        onSaved={(isoDate) => {
          setSavedDate(isoDate);
          setSeenOptimistic(true);
          setDiaryHold(null);
          watchedSpring.trigger();
          setTearKey((key) => key + 1);
        }}
        onError={() => setSeenOptimistic(false)}
        submit={async (formData) => {
          const pending = (async () => {
            if (ownedTitleId == null) {
              const result = await markTmdbTitleWatched(previewSnapshot(), formData);
              if (!result.ok) {
                throw new Error(result.error);
              }
              becomeOwned(result.titleId, { watched: true });
              return;
            }
            await markTitleWatched(ownedTitleId, formData);
          })();
          pendingSaveRef.current = pending;
          try {
            await pending;
          } finally {
            if (pendingSaveRef.current === pending) {
              pendingSaveRef.current = null;
            }
          }
        }}
      />

      <RatingSheet
        open={ratingOpen}
        titleId={ownedTitleId ?? "preview"}
        rating={state.rating}
        review={state.review}
        pending={pendingAction === "rating"}
        onClose={() => setRatingOpen(false)}
        onSave={(next) => handleSaveRating(next)}
      />
    </div>
  );
};

/** Same crescent as Hoy's «Hasta las 23:00» chip and Buscar's sheet; filled once pinned. */
const MoonIcon = ({ filled }: { filled: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    className="size-[1.15rem] shrink-0"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z" />
  </svg>
);

const BookmarkIcon = ({ filled }: { filled: boolean }) => (
  <svg viewBox="0 0 24 24" className="size-5" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M7 4.5h10.5a1 1 0 0 1 1 1V20L12.25 16.5 6 20V5.5a1 1 0 0 1 1-1Z" />
  </svg>
);

const EyeIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="m8.5 12.3 2.4 2.4 4.6-5" />
  </svg>
);

const StarIcon = ({ filled }: { filled: boolean }) => (
  <svg viewBox="0 0 24 24" className="size-5" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinejoin="round" d="m12 4.5 2.1 4.4 4.8.6-3.5 3.3.9 4.8L12 15.4 7.7 17.6l.9-4.8-3.5-3.3 4.8-.6Z" />
  </svg>
);

const ListIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" d="M6 8h12M6 12h12M6 16h7M16.5 15.5v5M14 18h5" />
  </svg>
);

/** «Ver esta noche» confirmed: a clapperboard snaps shut once over the button (FIL-I46-2). */
const ClapperSnap = () => (
  <span className="clapper-snap" aria-hidden="true">
    <svg viewBox="0 0 32 28" width="30" height="26" fill="none">
      <rect x="2" y="11" width="28" height="15" rx="2" fill="currentColor" opacity="0.92" />
      <g className="clapper-snap-arm">
        <rect x="2" y="4" width="28" height="6" rx="1.5" fill="currentColor" />
        <path d="M7 4 4 10M14 4l-3 6M21 4l-3 6M28 4l-3 6" stroke="var(--ink)" strokeWidth="2" />
      </g>
    </svg>
  </span>
);

/** «Vi esto» saved: the stub tears along its perforation and falls away (FIL-I46-2). */
const StubTear = () => (
  <span className="ficha-stub-tear" aria-hidden="true">
    <span className="ficha-stub-tear-half is-left" />
    <span className="ficha-stub-tear-half is-right" />
  </span>
);
