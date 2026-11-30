import { and, eq } from "drizzle-orm";
import { cache } from "react";
import { catalog, db, titles, type CatalogRow, type TitleKind } from "@/db";
import { findCatalogByTmdb, findOrCreateCatalog, flattenTitle } from "@/lib/catalog";
import {
  catalogEnrichmentPatch,
  catalogScorePatch,
  onlyMissingFields,
  type CatalogEnrichmentPatch,
} from "@/lib/catalog-enrich-core";
import { scheduleCatalogEnrichment, scheduleCatalogScore } from "@/lib/catalog-enrich";
import { resolveTitleMetadata } from "@/lib/metadata";
import { fetchImdbScore, isOmdbConfigured } from "@/lib/omdb";
import { getTmdbDetails, isTmdbConfigured } from "@/lib/tmdb";
import { catalogNeedsEnrichment, catalogNeedsScore } from "@/lib/title-preview";

/** The user's Title for this film, when they already have it (the preview then redirects). */
export const getOwnedTitleIdByTmdb = cache(
  async (userId: string, tmdbId: number, kind: TitleKind): Promise<string | null> => {
    const [row] = await db
      .select({ id: titles.id })
      .from(titles)
      .innerJoin(catalog, eq(titles.catalogId, catalog.id))
      .where(and(eq(titles.userId, userId), eq(catalog.tmdbId, tmdbId), eq(catalog.kind, kind)))
      .limit(1);
    return row?.id ?? null;
  },
);

/**
 * The shared row behind a preview. A film nobody saved yet gets its Catalog row
 * from TMDB details (cached a day) so the hero has what it needs; enrichment
 * (OMDb, MX availability, ambient) runs after the response, once per film.
 * Null when TMDB does not know the id.
 */
export const resolvePreviewCatalog = cache(
  async (tmdbId: number, kind: TitleKind): Promise<CatalogRow | null> => {
    const existing = await findCatalogByTmdb(tmdbId, kind);
    if (existing) {
      if (catalogNeedsEnrichment(existing)) {
        scheduleCatalogEnrichment(existing);
      } else if (catalogNeedsScore(existing) && isOmdbConfigured()) {
        scheduleCatalogScore(existing);
      }
      return existing;
    }

    if (!isTmdbConfigured()) {
      return null;
    }

    const details = await getTmdbDetails(tmdbId, kind).catch(() => null);
    if (!details?.name) {
      return null;
    }

    const { row } = await findOrCreateCatalog({
      tmdbId,
      kind,
      name: details.name,
      originalName: details.originalName,
      year: details.year,
      posterPath: details.posterPath,
    });
    if (catalogNeedsEnrichment(row)) {
      scheduleCatalogEnrichment(row);
    }
    return row;
  },
);

/**
 * An owned ficha on a row with an IMDb id but no score (FIL-61): the cached OMDb
 * score to stream into the hero, and the shared row filled after the response.
 * Null when nothing is missing or OMDb is not configured.
 */
export const resolveMissingScore = (
  row: Parameters<typeof scheduleCatalogScore>[0],
): Promise<CatalogEnrichmentPatch | null> | null => {
  if (!row.imdbId || !catalogNeedsScore(row) || !isOmdbConfigured()) {
    return null;
  }
  scheduleCatalogScore(row);
  return fetchImdbScore(row.imdbId)
    .then(catalogScorePatch)
    .catch(() => null);
};

/** The preview streams OMDb: a snapshot row needs it all, a Para ti row only the score (FIL-61). */
export const previewNeedsLookup = (row: CatalogRow) =>
  catalogNeedsEnrichment(row) || (catalogNeedsScore(row) && isOmdbConfigured());

/**
 * What the hero still lacks: on a snapshot row (IMDb, awards, runtime, genres)
 * the same cached TMDB + OMDb lookups enrichment makes; on a row with an IMDb id
 * but no score, the cached OMDb score alone. Awaited inside a Suspense boundary
 * so the first paint never waits for OMDb.
 */
export const resolvePreviewMetadata = cache(
  async (row: CatalogRow): Promise<CatalogEnrichmentPatch | null> => {
    if (catalogNeedsEnrichment(row)) {
      return resolveTitleMetadata(row.tmdbId, row.kind)
        .then((metadata) => catalogEnrichmentPatch(metadata))
        .catch(() => null);
    }
    if (row.imdbId && catalogNeedsScore(row) && isOmdbConfigured()) {
      return fetchImdbScore(row.imdbId)
        .then(catalogScorePatch)
        .catch(() => null);
    }
    return null;
  },
);

/**
 * The flat Title shape the ficha sections read, with nothing personal: no id
 * of the user's, no rating, not watched, in no list.
 */
export const previewTitleFromCatalog = (row: CatalogRow) => {
  const flat = flattenTitle({
    id: "",
    userId: "",
    catalogId: row.id,
    rating: null,
    impliedRating: null,
    review: null,
    platform: null,
    watchedAt: null,
    watchedUndated: false,
    seriesStatus: null,
    seriesSeason: null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    catalog: row,
  });
  return { ...flat, listItems: [] as never[] };
};

export type PreviewTitle = ReturnType<typeof previewTitleFromCatalog>;

/** The preview with the streamed lookup laid under it: stored values always win. */
export const withPreviewMetadata = (
  title: PreviewTitle,
  patch: CatalogEnrichmentPatch | null,
): PreviewTitle => {
  if (!patch) {
    return title;
  }
  const missing = onlyMissingFields(patch, title as Record<string, unknown>);
  return { ...title, ...missing };
};
