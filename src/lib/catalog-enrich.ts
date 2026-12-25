import { eq } from "drizzle-orm";
import { catalog, db, type CatalogRow } from "@/db";
import { scheduleAfterResponse } from "@/lib/after-response";
import { catalogEnrichmentPatch, catalogScorePatch, onlyMissingFields } from "@/lib/catalog-enrich-core";
import { resolveTitleMetadata } from "@/lib/metadata";
import { fetchImdbScore } from "@/lib/omdb";
import { formatAmbientRgb, isLegacyAmbient } from "@/lib/poster-ambient";
import { sampleAmbientFromPosterPath } from "@/lib/poster-ambient-server";
import { revalidateTitlePages } from "@/lib/revalidate-surfaces";
import { scheduleTonightRecompute } from "@/lib/tonight-store";
import { enrichWatchProvidersOnSave } from "@/lib/watch-providers-cache";
import { withTimeout } from "@/lib/with-timeout";

export type CatalogEnrichTarget = Pick<CatalogRow, "id" | "tmdbId" | "kind" | "name">;

/**
 * Fill a catalog row from TMDB + OMDb (details, credits, keywords, ratings,
 * awards), MX availability and the poster ambient. Runs once per film: every
 * user who saves it afterwards gets the finished row for free.
 */
export const enrichCatalog = async (
  row: CatalogEnrichTarget,
  options: {
    /** Backfills pass the stored row: only its empty columns get filled. */
    onlyMissing?: Record<string, unknown>;
    /** False: TMDB only, no OMDb call (Para ti's pool, FIL-I60-2); ratings come with a later save or backfill. */
    omdb?: boolean;
  } = {},
) => {
  const [resolved] = await Promise.all([
    resolveTitleMetadata(row.tmdbId, row.kind, { omdb: options.omdb }).catch(() => null),
    enrichWatchProvidersOnSave(row.id, row.tmdbId, row.kind),
  ]);

  if (!resolved) {
    return false;
  }

  const ambient = resolved.posterPath
    ? formatAmbientRgb(await sampleAmbientFromPosterPath(resolved.posterPath))
    : null;

  // Only fields that came back: a failed OMDb/TMDB lookup must not blank the shared row.
  const fresh = catalogEnrichmentPatch(resolved, { posterAmbient: ambient });
  const patch = options.onlyMissing ? onlyMissingFields(fresh, options.onlyMissing) : fresh;
  if (Object.keys(patch).length === 0) {
    return false;
  }

  await db.update(catalog).set(patch).where(eq(catalog.id, row.id));

  return true;
};

/** The whole ficha waits for this colour: past it the page opens with the warm neutral. */
const AMBIENT_WAIT_MS = 500;

/**
 * The ficha's poster colour (FIL-I93-1). A row with no colour, or the old indigo
 * reserve, is sampled again from its poster once and saved; the colour comes back
 * so the same visit already shows it, unless the poster is slow (FIL-117): then the
 * next visit does. Anything else is returned untouched.
 */
export const ensurePosterAmbient = async (
  row: { id: string; posterPath: string | null; posterAmbient: string | null },
): Promise<string | null> => {
  if (row.posterAmbient && !isLegacyAmbient(row.posterAmbient)) {
    return row.posterAmbient;
  }
  if (!row.posterPath) {
    return row.posterAmbient && !isLegacyAmbient(row.posterAmbient) ? row.posterAmbient : null;
  }
  const { posterPath } = row;
  const sample = async () => {
    try {
      const fresh = formatAmbientRgb(await sampleAmbientFromPosterPath(posterPath));
      await db.update(catalog).set({ posterAmbient: fresh }).where(eq(catalog.id, row.id));
      return fresh;
    } catch {
      return null;
    }
  };
  const sampled = sample();
  // A slow one still gets saved once the response is out.
  scheduleAfterResponse(async () => void (await sampled));
  return withTimeout(sampled, AMBIENT_WAIT_MS, null);
};

/**
 * Best-effort enrichment after the response. `userId`/`titleId` only drive the
 * follow-ups for the user who triggered it (their ficha, their Esta noche);
 * other users pick the data up on their next read.
 */
export const scheduleCatalogEnrichment = (
  row: CatalogEnrichTarget,
  follow: { userId?: string; titleId?: string } = {},
) => {
  scheduleAfterResponse(async () => {
    try {
      await enrichCatalog(row);
    } catch {
      // The catalog row exists with the search snapshot; enrichment is best-effort.
    }

    if (follow.titleId) {
      revalidateTitlePages(follow.titleId);
    }
    if (follow.userId) {
      scheduleTonightRecompute(follow.userId);
    }
  });
};

type CatalogScoreTarget = Pick<
  CatalogRow,
  "id" | "imdbId" | "imdbRating" | "imdbVotes" | "awards" | "rtScore" | "metascore"
>;

/**
 * Fill only the score columns a row is missing from OMDb (FIL-61): rows Para ti's
 * pool made know their IMDb id but never asked OMDb. The lookup is cached, so a
 * title IMDb has no score for costs one call a cache window, not one per view.
 */
export const fillCatalogScore = async (row: CatalogScoreTarget) => {
  if (!row.imdbId) {
    return false;
  }
  const patch = onlyMissingFields(
    catalogScorePatch(await fetchImdbScore(row.imdbId)),
    row as Record<string, unknown>,
  );
  if (Object.keys(patch).length === 0) {
    return false;
  }
  await db.update(catalog).set(patch).where(eq(catalog.id, row.id));
  return true;
};

/** Best-effort score fill after the response; the next read of the row shows it everywhere. */
export const scheduleCatalogScore = (row: CatalogScoreTarget) => {
  scheduleAfterResponse(async () => {
    try {
      await fillCatalogScore(row);
    } catch {
      // The ficha already showed the streamed score; the row tries again on its next view.
    }
  });
};
