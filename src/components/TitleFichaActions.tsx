"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, use, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { saveTmdbTitleInLists } from "@/app/actions/lists";
import { markTmdbTitleWatched, rateTmdbTitle } from "@/app/actions/title-preview";
import { pinTonightFromFicha, pinTonightFromSearch } from "@/app/actions/tonight";
import { addTitleFromTmdb, setTitleRating } from "@/app/actions/titles";
import { addToWatchlistById, markTitleWatched, removeFromWatchlistById } from "@/app/actions/watchlist";
import { MarkWatchedSheet } from "@/components/MarkWatchedSheet";
import { TrailerSlotSkeleton } from "@/components/PageSkeletons";
import { RatingSheet } from "@/components/RatingSheet";
import { SearchListPicker } from "@/components/tmdb-search/SearchListPicker";
import type { Platform } from "@/db/enums";
import { cn } from "@/lib/cn";
import { formatStarScore } from "@/lib/labels";
import { WATCHLIST_SAVE_LABEL } from "@/lib/mark-seen";
import { diffListSelection, initialListSelection, type SelectableList } from "@/lib/list-selection";
import { WATCHLIST_SLUG } from "@/lib/list-slugs";
import { useSpringFeedback } from "@/lib/motion";
import type { AddTitleFromTmdbInput } from "@/lib/add-title-from-tmdb";
import { handoffKey, writeFichaHandoff } from "@/lib/ficha-handoff";
import { diaryDayLabel, diaryMonthHref, type DiaryLog } from "@/lib/title-preview";
import { showToast } from "@/lib/toast";
import { addedToLists, TOAST_COPY, toastPoster } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";
import { actionErrorMessage, useStickyOptimistic } from "@/lib/use-optimistic-action";
import { showDiaryToast } from "@/lib/quick-rate-toast";
import { TrailerButton, type FichaTrailer } from "@/components/ficha/TrailerButton";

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
  /**
   * The film's trailer (FIL-I92-1): the white button opens it; without one the button is «Quiero ver».
   * A promise, so the other actions never wait for TMDB (FIL-117).
   */
  trailer?: Promise<FichaTrailer | null>;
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

/** FIL-I92-1: a glass circle; white (`is-on`) while its action is active. */
const groupItemClass = (active: boolean) =>
  cn(
    "ficha-action cine-disco ficha-circle press-scale relative shrink-0 transition-[color,background-color,opacity] duration-[var(--duration-hover)] ease-[var(--ease-out)]",
    focusRing,
    active && "is-on",
  );

/**
 * Ficha actions (FIL-I92-1): one main button, «Tráiler» (or «Quiero ver» when the film has
 * none), and four glass circles, Esta noche · Quiero ver · Vista · Listas, that turn white while
 * active. The nota lives inside «Vista». Esta noche (the moon of FIL-I3-4) adds to Quiero ver
 * when needed and pins; it is hidden once the title is watched.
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
  trailer,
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
  // «Vi esto» saved: the stub tears off the button once (FIL-I46-2).
  const [tearKey, setTearKey] = useState(0);
  const [isPinning, setPinning] = useState(false);
  const { value: state, error, isSaving, run, setError } = useStickyOptimistic(
    { watched, inWatchlist, rating, review, pinned: pinnedTonight },
    sameActionState,
    `ficha:${titleId ?? `${snapshot?.kind}:${snapshot?.tmdbId}`}`,
  );
  const watchedSpring = useSpringFeedback();
  const pinSpring = useSpringFeedback();
  const ratingSpring = useSpringFeedback();
  const watchlistSpring = useSpringFeedback();
  const [isLogging, setLogging] = useState(false);
  const [listsError, setListsError] = useState<string | null>(null);
  const [isSavingLists, setSavingLists] = useState(false);

  // Preview: the lists it was saved in from here. The page keeps its first answer, so it is kept here (FIL-145).
  const [savedListIds, setSavedListIds] = useState<string[]>([]);
  const watchlistId = previewLists.find((list) => list.slug === WATCHLIST_SLUG)?.id;
  const previewSelection = initialListSelection({
    lists: previewLists,
    memberListIds: savedListIds,
    inWatchlist: state.inWatchlist,
  });
  const shownListCount = titleId == null ? previewSelection.filter((id) => id !== watchlistId).length : listCount;

  // Preview: the Title the first action created. The ficha stays on screen (FIL-I30-5).
  const [createdTitleId, setCreatedTitleId] = useState<string | null>(null);
  const ownedTitleId = titleId ?? createdTitleId;
  // Every action re-renders the page with a new promise: the first one is already on its way.
  const [firstTrailer] = useState(trailer);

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

  const displayedWatched = state.watched || seenOptimistic;
  // Before the premiere (UX-03) there is nothing to watch tonight, mark or rate: Quiero ver leads.
  const beforeRelease = prerelease && !diaryLog && !displayedWatched && state.rating == null;

  const handlePin = () => {
    if (state.pinned || isPinning) {
      return;
    }
    setPinning(true);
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
    if (isSaving("watchlist")) {
      return;
    }
    const next = explicit ?? !state.inWatchlist;
    watchlistSpring.trigger();
    const save = async () => {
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
      // The button already changed; the toast waits, so it never says yes to a save that failed.
      showToast({
        title: next ? TOAST_COPY.addedWatchlist : TOAST_COPY.removedWatchlist,
        description: titleName,
        poster,
        action: { label: "Deshacer", onClick: () => latest.current.toggleWatchlist(!next) },
      });
    };
    run({ ...state, inWatchlist: next }, save, "watchlist");
  };

  /** «Vista» opens the diary sheet, with its nota: to mark the title seen, or to change both once it is. */
  const handleOpenSeen = () => {
    watchedSpring.trigger();
    setSeenOpen(true);
  };

  const handleSaveRating = (next: { rating: number | null; review: string }, undoing = false) => {
    const before = { rating: state.rating, review: state.review ?? "" };
    // The sheet stays open, with what was written, until the save lands.
    const landed = () => {
      setRatingOpen(false);
      showToast({
        title: TOAST_COPY.ratingSaved,
        description: titleName,
        poster,
        action: undoing ? undefined : { label: "Deshacer", onClick: () => latest.current.saveRating(before, true) },
      });
    };
    const save = async () => {
      const formData = new FormData();
      if (next.rating != null) {
        formData.set("rating", String(next.rating));
      }
      formData.set("review", next.review);
      if (ownedTitleId == null) {
        // Nothing to keep: no Title for an empty nota.
        if (next.rating == null && !next.review) {
          setRatingOpen(false);
          return;
        }
        const result = await rateTmdbTitle(previewSnapshot(), formData);
        if (!result.ok) {
          throw new Error(result.error);
        }
        becomeOwned(result.titleId);
        landed();
        return;
      }
      await setTitleRating(ownedTitleId, formData);
      landed();
    };
    run({ ...state, rating: next.rating, review: next.review || null }, save, "rating");
  };

  // «Deshacer» is tapped seconds later: it must act on the title as it is then (a preview is already saved).
  const latest = useRef({ toggleWatchlist: handleToggleWatchlist, saveRating: handleSaveRating });
  useEffect(() => {
    latest.current = { toggleWatchlist: handleToggleWatchlist, saveRating: handleSaveRating };
  });

  /** Preview «Lista»: the Title is born in the confirmed lists. */
  const handleConfirmPreviewLists = async (selectedIds: string[]) => {
    const { add, remove, changed } = diffListSelection(previewSelection, selectedIds);
    if (!changed) {
      setListsOpen(false);
      return;
    }
    setListsError(null);
    setSavingLists(true);
    try {
      const result = await saveTmdbTitleInLists({ tmdb: previewSnapshot(), add, remove });
      if (!result.ok) {
        setListsError(result.error);
        return;
      }
      showToast({
        title: remove.length > 0 ? TOAST_COPY.listsUpdated : addedToLists(add.length),
        description: titleName,
        poster,
      });
      setListsOpen(false);
      setSavedListIds(selectedIds);
      const queued = watchlistId ? selectedIds.includes(watchlistId) : state.inWatchlist;
      if (queued !== state.inWatchlist) {
        // Already saved with the lists: only the bookmark has to follow.
        run({ ...state, inWatchlist: queued }, async () => {});
      }
      becomeOwned(result.titleId, { inWatchlist: queued });
    } catch (caught) {
      setListsError(actionErrorMessage(caught));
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
    const from = window.location.pathname;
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
        // Whoever already went elsewhere stays there: the toast tells them it was logged.
        if (window.location.pathname === from) {
          router.push(diaryMonthHref(diaryLog.date));
        }
      } finally {
        setLogging(false);
      }
    });
  };

  // The main button: «Tráiler», or «Quiero ver» when there is none (nothing to offer once watched).
  const quieroVerButton =
    beforeRelease || !displayedWatched ? (
      <button
        type="button"
        onClick={() => handleToggleWatchlist()}
        aria-disabled={isSaving("watchlist") || undefined}
        aria-pressed={state.inWatchlist}
        className={cn(
          "cine-cristal press-scale h-[3.25rem] w-full sm:w-auto sm:min-w-[11rem]",
          watchlistSpring.className,
          focusRing,
        )}
      >
        <BookmarkIcon filled={state.inWatchlist} />
        {state.inWatchlist ? "En Quiero ver" : "Quiero ver"}
      </button>
    ) : null;
  const showMoon = !diaryLog && !beforeRelease && !displayedWatched;

  return (
    <div
      className="ficha-actions-a ficha-enter flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center"
      style={{ "--i": 5 } as CSSProperties}
    >
      {diaryLog ? (
        <button
          type="button"
          onClick={handleLogDiary}
          disabled={isLogging}
          aria-busy={isLogging || undefined}
          className={cn(
            "cine-cristal press-scale h-[3.25rem] w-full disabled:opacity-70 sm:w-auto",
            focusRing,
          )}
        >
          <CheckIcon />
          {isLogging ? "Anotando…" : `Registrar vista · ${diaryDayLabel(diaryLog.date)}`}
        </button>
      ) : trailer ? (
        <Suspense fallback={<TrailerSlotSkeleton />}>
          <TrailerOr trailer={firstTrailer ?? trailer} titleName={titleName}>
            {quieroVerButton}
          </TrailerOr>
        </Suspense>
      ) : (
        quieroVerButton
      )}

      <div role="group" aria-label="Acciones del título" className="ficha-circles flex items-center justify-center gap-3">
        {showMoon ? (
          state.pinned ? (
            <Link
              href={HOY_PARA_TI_HREF}
              aria-label="Fijada para esta noche. Ver en Inicio"
              className={cn(groupItemClass(true), pinSpring.className)}
            >
              <MoonIcon filled />
            </Link>
          ) : (
            <button
              type="button"
              onClick={handlePin}
              aria-disabled={isPinning || undefined}
              aria-busy={isPinning || undefined}
              aria-label="Ver esta noche"
              className={groupItemClass(false)}
            >
              <MoonIcon filled={false} />
            </button>
          )
        ) : null}

        <button
          type="button"
          onClick={() => handleToggleWatchlist()}
          aria-disabled={isSaving("watchlist") || undefined}
          aria-pressed={state.inWatchlist}
          aria-label={state.inWatchlist ? "En Quiero ver. Quitar" : "Agregar a Quiero ver"}
          className={cn(groupItemClass(state.inWatchlist), watchlistSpring.className)}
        >
          <BookmarkIcon filled={state.inWatchlist} />
        </button>

        {diaryLog ? (
          // Diario mode logs the viewing from the main button; the nota is set here.
          <button
            type="button"
            onClick={() => {
              ratingSpring.trigger();
              setError(null);
              setRatingOpen(true);
            }}
            aria-expanded={ratingOpen}
            aria-label={state.rating != null ? `Tu calificación: ${formatStarScore(state.rating)}. Cambiar` : "Calificar"}
            className={cn(groupItemClass(state.rating != null), ratingSpring.className)}
          >
            {state.rating != null ? (
              <span className="text-[15px] font-bold tabular-nums">{formatStarScore(state.rating)}</span>
            ) : (
              <StarIcon filled={false} />
            )}
          </button>
        ) : beforeRelease ? null : (
          <button
            type="button"
            onClick={handleOpenSeen}
            aria-haspopup="dialog"
            aria-pressed={displayedWatched}
            aria-label={
              displayedWatched
                ? state.rating != null
                  ? `Vista, tu calificación: ${formatStarScore(state.rating)}. Cambiar`
                  : "Vista. Poner tu calificación"
                : "Marcar como vista"
            }
            className={cn(groupItemClass(displayedWatched), "spring-fill", watchedSpring.className)}
          >
            {displayedWatched ? <CheckIcon /> : <EyeIcon />}
            {tearKey > 0 ? <StubTear key={tearKey} /> : null}
          </button>
        )}

        <button
          type="button"
          onClick={() => setListsOpen((current) => !current)}
          aria-expanded={listsOpen}
          aria-controls={listsPanelId}
          aria-label={shownListCount > 0 ? `En ${shownListCount} ${shownListCount === 1 ? "lista" : "listas"}` : "Agregar a una lista"}
          className={groupItemClass(listsOpen || shownListCount > 0)}
        >
          <ListIcon />
          {shownListCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-ink px-1 text-[11px] font-bold leading-4 text-paper ring-1 ring-white/30" aria-hidden="true">
              {shownListCount}
            </span>
          ) : null}
        </button>
      </div>

      {error && !ratingOpen ? (
        <p role="alert" className="vidrio-aviso text-center sm:basis-full">
          {error}
        </p>
      ) : null}

      {listsOpen ? (
        <div id={listsPanelId} className="text-left sm:basis-full">
          {titleId == null ? (
            <div className="ficha-panel">
              <SearchListPicker
                lists={previewLists}
                initialIds={previewSelection}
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
        // An undated «vista alguna vez» (FIL-I50) has no day to prefill.
        initialWatchedAt={displayedWatched && !(watchedUndated && !savedDate) ? (savedDate ?? watchedAt) : null}
        rating={state.rating}
        review={state.review}
        platform={platform}
        posterPath={posterPath ?? snapshot?.posterPath}
        saveLabel={displayedWatched || !state.inWatchlist ? "Guardar en el diario" : WATCHLIST_SAVE_LABEL}
        onClose={() => setSeenOpen(false)}
        onSaved={(isoDate, savedRating, { review }) => {
          setSavedDate(isoDate);
          setSeenOptimistic(true);
          watchedSpring.trigger();
          setTearKey((key) => key + 1);
          run({ ...state, watched: true, inWatchlist: false, rating: savedRating, review }, async () => {});
        }}
        onError={() => setSeenOptimistic(false)}
        submit={async (formData) => {
          if (ownedTitleId == null) {
            const result = await markTmdbTitleWatched(previewSnapshot(), formData);
            if (!result.ok) {
              throw new Error(result.error);
            }
            becomeOwned(result.titleId, { watched: true });
            return null;
          }
          return markTitleWatched(ownedTitleId, formData);
        }}
      />

      <RatingSheet
        open={ratingOpen}
        titleId={ownedTitleId ?? "preview"}
        rating={state.rating}
        review={state.review}
        pending={isSaving("rating")}
        error={error}
        onClose={() => setRatingOpen(false)}
        onSave={(next) => handleSaveRating(next)}
      />
    </div>
  );
};

/** «Tráiler» once TMDB answers; `children` when the film has none. */
const TrailerOr = ({
  trailer,
  titleName,
  children,
}: {
  trailer: Promise<FichaTrailer | null>;
  titleName: string;
  children: ReactNode;
}) => {
  const found = use(trailer);
  return found ? (
    <TrailerButton trailerKey={found.key} titleName={titleName} backdropSrc={found.backdropSrc} />
  ) : (
    children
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

/** «Vi esto» saved: the stub tears along its perforation and falls away (FIL-I46-2). */
const StubTear = () => (
  <span className="ficha-stub-tear" aria-hidden="true">
    <span className="ficha-stub-tear-half is-left" />
    <span className="ficha-stub-tear-half is-right" />
  </span>
);
