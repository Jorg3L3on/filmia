import { TitleKind } from "@/db";
import { EMPTY_SCORE, fetchImdbScore, isOmdbConfigured } from "@/lib/omdb";
import {
  getTmdbDetails,
  getTmdbExternalIds,
  isTmdbConfigured,
  searchTmdbMulti,
  searchTmdbMultiPage,
  type TmdbGenre,
  type TmdbKeyword,
  type TmdbPerson,
} from "@/lib/tmdb";

export type TitleMetadata = {
  tmdbId: number | null;
  posterPath: string | null;
  backdropPath?: string | null;
  runtimeMinutes?: number | null;
  /** Movies: worldwide box office in USD (FIL-I70-1). */
  revenueUsd?: number | null;
  /** Movies: production budget in USD (FIL-I72-2). */
  budgetUsd?: number | null;
  imdbId: string | null;
  imdbRating: number | null;
  imdbVotes?: number | null;
  /** Raw OMDb awards sentence (see `src/lib/awards.ts`). */
  awards?: string | null;
  /** Rotten Tomatoes / Metascore, 0–100 (FIL-I36). */
  rtScore?: number | null;
  metascore?: number | null;
  tmdbGenres: TmdbGenre[];
  tmdbKeywords?: TmdbKeyword[];
  tmdbPeople?: TmdbPerson[];
  originalLanguage?: string | null;
  overview?: string | null;
  name?: string;
  originalName?: string | null;
  /** Extra search strings: MX, original, en-US when different (FIL-I48-1). */
  alternateNames?: string[];
  year?: number | null;
};

export const metadataServicesConfigured = () => ({
  tmdb: isTmdbConfigured(),
  omdb: isOmdbConfigured(),
});

export const resolveTitleMetadata = async (
  tmdbId: number,
  kind: TitleKind,
  /** `omdb: false` skips the OMDb call (its free quota is small): TMDB data only (FIL-I60-2). */
  options: { omdb?: boolean } = {},
): Promise<TitleMetadata> => {
  const [details, imdbId] = await Promise.all([
    getTmdbDetails(tmdbId, kind),
    getTmdbExternalIds(tmdbId, kind),
  ]);

  const score = imdbId && options.omdb !== false ? await fetchImdbScore(imdbId) : EMPTY_SCORE;

  return {
    tmdbId: details.tmdbId,
    posterPath: details.posterPath,
    backdropPath: details.backdropPath,
    runtimeMinutes: details.runtimeMinutes,
    revenueUsd: details.revenueUsd ?? null,
    budgetUsd: details.budgetUsd ?? null,
    imdbId,
    imdbRating: score.rating,
    imdbVotes: score.votes,
    awards: score.awards,
    rtScore: score.rt,
    metascore: score.metascore,
    tmdbGenres: details.genres,
    tmdbKeywords: details.keywords,
    tmdbPeople: details.people,
    originalLanguage: details.originalLanguage,
    overview: details.overview,
    name: details.name,
    originalName: details.originalName,
    alternateNames: details.alternateNames,
    year: details.year,
  };
};

export const searchTmdbCatalog = searchTmdbMulti;
export const searchTmdbCatalogPage = searchTmdbMultiPage;
