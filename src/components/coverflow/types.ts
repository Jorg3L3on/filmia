import type { Platform, SeriesStatus, TitleKind } from "@/db";
import type { WatchProviderOffer } from "@/lib/watch-providers";

/** What a recommended card (not in the library) knows about the film, enough to open its preview. */
export type RecoMeta = {
  tmdbId: number;
  seedName: string | null;
  sourceKind: "recommendations" | "discover";
  originalName: string | null;
  backdropPath: string | null;
  overview: string | null;
  /** Added to Quiero ver (or pinned) during this visit: the badge says so. */
  saved?: boolean;
};

export type CoverflowGenre = {
  id: number;
  name: string;
};

export type CoverflowTitle = {
  id: string;
  name: string;
  /** TMDB's original title; the footer shows it under `name` when it differs (FIL-I48-3). */
  originalName?: string | null;
  kind: TitleKind;
  year: number | null;
  rating: number | null;
  posterPath: string | null;
  platform: Platform | null;
  imdbRating: number | null;
  watched?: boolean;
  review?: string | null;
  seriesStatus?: SeriesStatus | null;
  seriesSeason?: number | null;
  flatrateProviders?: WatchProviderOffer[];
  /** TMDB genres for cinematic Qué ver meta line. */
  genres?: CoverflowGenre[];
  /** Shared lists (FIL-I18): who put it there, when, with what note. */
  addedBy?: CoverflowAddedBy;
  /** The viewer never saved this film (a shared list): no «Mover a otra lista». */
  noEntry?: boolean;
};

export type CoverflowAddedBy = {
  /** Null once that account is gone. */
  id: string | null;
  name: string | null;
  addedAt: string;
  note: string | null;
};

export type CoverflowDeckProps = {
  titles: CoverflowTitle[];
  className?: string;
  listId?: string;
  /** List decks: where «Mover a otra lista» can take a title. */
  moveLists?: readonly { id: string; name: string }[];
  variant?: "page" | "sheet";
  onActiveChange?: (index: number, title: CoverflowTitle) => void;
  /**
   * `watched` = cinematic meta only;
   * `list` = cinematic list deck (stub, chips, hold menu with «Quitar de la lista»).
   */
  footer?: "full" | "watched" | "list";
  /** Focused card on mount / remount. */
  initialIndex?: number;
  /** Parent-driven move (Hoy's lens rail). Each new `seq` jumps once to `index`. */
  focusRequest?: { index: number; seq: number };
  /** Keep the hero in `?carta=` and start there on the way back (list decks; Hoy does its own). */
  syncCardParam?: boolean;
  /** Server-side `?carta=` so the first paint matches the client. */
  initialCardId?: string | null;
};
