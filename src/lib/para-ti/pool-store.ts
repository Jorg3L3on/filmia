import { and, eq, max, sql } from "drizzle-orm";
import { catalog, db, paraTiPool } from "@/db";
import { findCatalogByTmdb, findOrCreateCatalog } from "@/lib/catalog";
import { enrichCatalog } from "@/lib/catalog-enrich";
import { ERAS } from "@/lib/para-ti/rank";
import {
  DEFAULT_REFRESH_CAPS,
  poolAntojo,
  poolKeyId,
  poolName,
  refreshParaTiPools,
  type ListedCandidate,
  type MaterializeResult,
  type PoolKey,
  type PoolRow,
  type RefreshCaps,
} from "@/lib/para-ti/refresh";
import { parseStoredKeywords, parseStoredPeople } from "@/lib/tonight-store";
import { discoverTmdb } from "@/lib/tmdb";
import { isWatchProvidersCacheFresh } from "@/lib/watch-providers";
import { refreshWatchProvidersMx } from "@/lib/watch-providers-cache";

/** TMDB calls one enrichment costs: details, external ids, MX providers (the poster is the image CDN). */
const ENRICH_TMDB_CALLS = 3;

const poolFreshness = async () => {
  const rows = await db
    .select({ antojo: paraTiPool.antojo, kind: paraTiPool.kind, at: max(paraTiPool.fetchedAt) })
    .from(paraTiPool)
    .groupBy(paraTiPool.antojo, paraTiPool.kind);
  // The stored name is the pool's own («reir» or «reir@1990s»), so the id is built from it as is.
  return new Map(rows.map((row) => [`${row.antojo}:${row.kind}`, row.at?.getTime() ?? 0]));
};

/**
 * Distinct candidates per antojo × kind × decade across the antojo's base pool and its slices
 * (FIL-I61-4), keyed by the slice's id: how thin each decade is.
 */
const poolDepth = async () => {
  const rows = await db
    .select({ antojo: paraTiPool.antojo, kind: paraTiPool.kind, catalogId: paraTiPool.catalogId, year: catalog.year })
    .from(paraTiPool)
    .innerJoin(catalog, eq(catalog.id, paraTiPool.catalogId));
  const seen = new Map<string, Set<string>>();
  for (const row of rows) {
    const era = ERAS.find((item) => row.year != null && row.year >= item.from && row.year <= item.to);
    if (!era) continue;
    const id = poolKeyId({ antojo: poolAntojo(row.antojo), kind: row.kind, era: era.id });
    let titles = seen.get(id);
    if (!titles) seen.set(id, (titles = new Set()));
    titles.add(row.catalogId);
  }
  return new Map([...seen].map(([id, titles]) => [id, titles.size]));
};

/**
 * The pool's Catalog row for a discover hit. A new or bare row gets TMDB enrichment (genres,
 * keywords, people, runtime, providers, ambient) without OMDb: its free quota stays for saves;
 * a known row only refreshes MX providers when they are older than a week.
 */
export const materializePoolTitle = async (
  candidate: ListedCandidate,
  { allowCreate }: { allowCreate: boolean },
): Promise<MaterializeResult> => {
  const existing = await findCatalogByTmdb(candidate.tmdbId, candidate.kind);
  if (!existing && !allowCreate) {
    return null;
  }
  const { row, created } = existing
    ? { row: existing, created: false }
    : await findOrCreateCatalog({
        tmdbId: candidate.tmdbId,
        kind: candidate.kind,
        name: candidate.name,
        originalName: candidate.originalName,
        year: candidate.year,
        posterPath: candidate.posterPath,
      });

  const bare = parseStoredKeywords(row.tmdbKeywords).length === 0 && parseStoredPeople(row.tmdbPeople).length === 0;
  if (created || bare) {
    try {
      await enrichCatalog(row, { omdb: false });
    } catch {
      // The row keeps the discover snapshot; the next run tries again.
    }
    return { catalogId: row.id, created, tmdbCalls: ENRICH_TMDB_CALLS };
  }
  if (!isWatchProvidersCacheFresh(row.watchProvidersFetchedAt)) {
    try {
      await refreshWatchProvidersMx(row.id, row.tmdbId, row.kind);
    } catch {
      // Stale providers are better than none: the row stays in the pool.
    }
    return { catalogId: row.id, created: false, tmdbCalls: 1 };
  }
  return { catalogId: row.id, created: false, tmdbCalls: 0 };
};

/** Replace one pool in one batch. */
const writePool = async (key: PoolKey, rows: readonly PoolRow[], at: Date) => {
  const name = poolName(key);
  const where = and(eq(paraTiPool.antojo, name), eq(paraTiPool.kind, key.kind));
  await db.batch([
    db.delete(paraTiPool).where(where),
    db.insert(paraTiPool).values(
      rows.map((row) => ({
        antojo: name,
        kind: key.kind,
        catalogId: row.catalogId,
        rank: row.rank,
        voteAverage: row.voteAverage,
        voteCount: row.voteCount,
        fetchedAt: at,
      })),
    ),
  ]);
};

/** One refresh run over the real TMDB and database (the cron and `npm run para-ti:llenar`). */
export const runParaTiRefresh = (caps: Partial<RefreshCaps> = {}, now = new Date()) => {
  const startedAt = Date.now();
  return refreshParaTiPools(
    {
      now,
      freshness: poolFreshness,
      discover: (options) => discoverTmdb(options),
      materialize: materializePoolTitle,
      writePool,
      depth: poolDepth,
      elapsedMs: () => Date.now() - startedAt,
    },
    { ...DEFAULT_REFRESH_CAPS, ...caps },
  );
};

/** Rows per antojo × kind, for the fill script and checks. */
export const paraTiPoolCounts = async () => {
  const rows = await db
    .select({ antojo: paraTiPool.antojo, kind: paraTiPool.kind, rows: sql<number>`count(*)::int` })
    .from(paraTiPool)
    .groupBy(paraTiPool.antojo, paraTiPool.kind);
  return rows.sort((a, b) => a.antojo.localeCompare(b.antojo) || a.kind.localeCompare(b.kind));
};
