import type { TitleMetadata } from "@/lib/metadata";
import type { ImdbScore } from "@/lib/omdb";
import type { TmdbGenre, TmdbKeyword, TmdbPerson } from "@/lib/tmdb";

/** The catalog columns enrichment may write. */
export type CatalogEnrichmentPatch = Partial<{
  name: string;
  originalName: string;
  /** Extra search strings: MX, original, en-US when different (FIL-I48-1). */
  alternateNames: string[];
  year: number;
  posterPath: string;
  backdropPath: string;
  runtimeMinutes: number;
  /** Worldwide box office in USD (FIL-I70-1). */
  revenueUsd: number;
  /** Production budget in USD (FIL-I72-2). */
  budgetUsd: number;
  imdbId: string;
  imdbRating: number;
  imdbVotes: number;
  awards: string;
  rtScore: number;
  metascore: number;
  overview: string;
  tmdbGenres: TmdbGenre[];
  tmdbKeywords: TmdbKeyword[];
  tmdbPeople: TmdbPerson[];
  originalLanguage: string;
  posterAmbient: string;
}>;

const text = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const positive = (value: number | null | undefined) =>
  value != null && Number.isFinite(value) && value > 0 ? value : undefined;

/** Critic scores: 0 is a real score, so only null / out of range is "missing". */
const percent = (value: number | null | undefined) =>
  value != null && Number.isInteger(value) && value >= 0 && value <= 100 ? value : undefined;

const nonEmpty = <T>(value: T[] | null | undefined) =>
  value && value.length > 0 ? value : undefined;

/**
 * The three title columns enrichment and the title backfill both write.
 * An empty alternate list is omitted so a thin response cannot wipe strings
 * already stored.
 */
export const catalogTitlePatch = (
  resolved: Pick<TitleMetadata, "name" | "originalName" | "alternateNames">,
): CatalogEnrichmentPatch => {
  const patch: CatalogEnrichmentPatch = {
    name: text(resolved.name),
    originalName: text(resolved.originalName),
    alternateNames: nonEmpty(resolved.alternateNames),
  };

  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as CatalogEnrichmentPatch;
};

/**
 * Only what the lookup actually returned. The catalog is shared, so a missing
 * value — a dead OMDb key, a TMDB hiccup, a field TMDB lacks — must never
 * overwrite data another user already sees; the column simply stays as is.
 */
export const catalogEnrichmentPatch = (
  resolved: TitleMetadata,
  extra: { posterAmbient?: string | null } = {},
): CatalogEnrichmentPatch => {
  const patch: CatalogEnrichmentPatch = {
    ...catalogTitlePatch(resolved),
    year: positive(resolved.year),
    posterPath: text(resolved.posterPath),
    backdropPath: text(resolved.backdropPath),
    runtimeMinutes: positive(resolved.runtimeMinutes),
    revenueUsd: positive(resolved.revenueUsd),
    budgetUsd: positive(resolved.budgetUsd),
    imdbId: text(resolved.imdbId),
    imdbRating: positive(resolved.imdbRating),
    imdbVotes: positive(resolved.imdbVotes),
    awards: text(resolved.awards),
    rtScore: percent(resolved.rtScore),
    metascore: percent(resolved.metascore),
    overview: text(resolved.overview),
    tmdbGenres: nonEmpty(resolved.tmdbGenres),
    tmdbKeywords: nonEmpty(resolved.tmdbKeywords),
    tmdbPeople: nonEmpty(resolved.tmdbPeople),
    originalLanguage: text(resolved.originalLanguage),
    posterAmbient: text(extra.posterAmbient),
  };

  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as CatalogEnrichmentPatch;
};

/** The score columns alone, from one OMDb answer (FIL-61): only what came back. */
export const catalogScorePatch = (score: ImdbScore): CatalogEnrichmentPatch => {
  const patch: CatalogEnrichmentPatch = {
    imdbRating: positive(score.rating),
    imdbVotes: positive(score.votes),
    awards: text(score.awards),
    rtScore: percent(score.rt),
    metascore: percent(score.metascore),
  };

  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as CatalogEnrichmentPatch;
};

const isEmpty = (value: unknown) =>
  value == null || value === "" || (Array.isArray(value) && value.length === 0);

/** Backfills: keep only the fields the row is still missing; never replace stored data. */
export const onlyMissingFields = (
  patch: CatalogEnrichmentPatch,
  current: Record<string, unknown>,
): CatalogEnrichmentPatch =>
  Object.fromEntries(
    Object.entries(patch).filter(([key]) => isEmpty(current[key])),
  ) as CatalogEnrichmentPatch;
