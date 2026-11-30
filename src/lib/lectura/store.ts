import { and, count, eq, isNotNull, max } from "drizzle-orm";
import { catalog, catalogDna, db, titles, userLectura } from "@/db";
import { DNA_SCHEMA_VERSION } from "@/lib/adn/traits";
import { buildFeatureSpace, type FeatureSpace } from "@/lib/lectura/features";
import { evidenceWeight, readTaste, type Evidence } from "@/lib/lectura/taste";

/**
 * FIL-I65-3 · La lectura over Postgres. The feature space (every catalog title with a poster, its
 * ADN reading and facts) is built once per server instance while the readings do not change. A
 * person's reading is stored per situation with the library and catalog versions it came from,
 * and computed again when either changes.
 */

export const SITUATION_SOLO = "solo";
/** How many of the best titles a stored reading keeps. */
export const LECTURA_TOP = 1500;

const CACHE_TTL_MS = 10 * 60 * 1000;
let spaceCache: { version: string; at: number; space: FeatureSpace } | null = null;

/** What the space depends on: titles with a poster and the readings on the current schema. */
export const catalogVersion = async () => {
  const [[titlesRow], [dnaRow]] = await Promise.all([
    db.select({ n: count() }).from(catalog).where(isNotNull(catalog.posterPath)),
    db
      .select({ n: count(), at: max(catalogDna.readAt) })
      .from(catalogDna)
      .where(eq(catalogDna.schemaVersion, DNA_SCHEMA_VERSION)),
  ]);
  return `${titlesRow?.n ?? 0}:${dnaRow?.n ?? 0}:${dnaRow?.at?.getTime() ?? 0}:v${DNA_SCHEMA_VERSION}`;
};

/** The catalog's feature space, shared by every person on this instance. */
export const loadFeatureSpace = async (version?: string): Promise<{ version: string; space: FeatureSpace }> => {
  const current = version ?? (await catalogVersion());
  if (spaceCache && spaceCache.version === current && Date.now() - spaceCache.at < CACHE_TTL_MS) {
    return { version: current, space: spaceCache.space };
  }
  const rows = await db
    .select({
      id: catalog.id,
      imdbRating: catalog.imdbRating,
      imdbVotes: catalog.imdbVotes,
      year: catalog.year,
      traits: catalogDna.traits,
      confidence: catalogDna.confidence,
      schemaVersion: catalogDna.schemaVersion,
    })
    .from(catalog)
    .leftJoin(catalogDna, eq(catalogDna.catalogId, catalog.id))
    .where(isNotNull(catalog.posterPath));
  const space = buildFeatureSpace(
    rows.map((row) => ({
      id: row.id,
      traits: row.schemaVersion === DNA_SCHEMA_VERSION ? row.traits : null,
      confidence: row.confidence,
      imdbRating: row.imdbRating,
      imdbVotes: row.imdbVotes,
      year: row.year,
    })),
  );
  spaceCache = { version: current, at: Date.now(), space };
  return { version: current, space };
};

export const forgetFeatureSpace = () => {
  spaceCache = null;
};

/** Count and last update of the person's titles: a rating, a save or a removal changes it. */
export const libraryVersion = async (userId: string) => {
  const [row] = await db
    .select({ n: count(), at: max(titles.updatedAt) })
    .from(titles)
    .where(eq(titles.userId, userId));
  return `${row?.n ?? 0}:${row?.at?.getTime() ?? 0}`;
};

/** The person's library as evidence rows of the space, plus every catalog id they own. */
export const loadLibraryEvidence = async (userId: string, space: FeatureSpace) => {
  const rows = await db
    .select({
      catalogId: titles.catalogId,
      rating: titles.rating,
      impliedRating: titles.impliedRating,
      watchedAt: titles.watchedAt,
      seriesStatus: titles.seriesStatus,
    })
    .from(titles)
    .where(eq(titles.userId, userId));
  const owned = new Set(rows.map((row) => row.catalogId));
  const saved = new Set(rows.flatMap((row) => (row.watchedAt == null && row.seriesStatus == null ? [row.catalogId] : [])));
  const evidence: Evidence[] = rows.flatMap((row) => {
    const at = space.index.get(row.catalogId);
    if (at == null) return [];
    const weight = evidenceWeight({
      saved: row.watchedAt == null && row.seriesStatus == null,
      rating: row.rating ?? row.impliedRating,
      implied: row.rating == null && row.impliedRating != null,
    });
    return weight === 0 ? [] : [{ row: at, weight }];
  });
  return { evidence, owned, saved };
};

export type LecturaReading = {
  cold: boolean;
  evidence: number;
  /**
   * The best catalog titles the person has not watched, best first, with their standardized score;
   * `saved` marks the ones already in Quiero ver (they are read like the rest).
   */
  top: Array<{ catalogId: string; score: number; saved: boolean }>;
  computedAt: Date;
};

const parseTop = (value: unknown): LecturaReading["top"] =>
  Array.isArray(value)
    ? value.flatMap((item) =>
        Array.isArray(item) && typeof item[0] === "string" && typeof item[1] === "number"
          ? [{ catalogId: item[0], score: item[1], saved: item[2] === 1 }]
          : [],
      )
    : [];

/** Computes a reading now (no storage). */
export const computeLectura = async (userId: string, versionHint?: string) => {
  const { version, space } = await loadFeatureSpace(versionHint);
  const { evidence, owned, saved } = await loadLibraryEvidence(userId, space);
  const candidates: number[] = [];
  space.ids.forEach((id, at) => {
    if (!owned.has(id) || saved.has(id)) candidates.push(at);
  });
  const reading = readTaste(space, evidence, candidates);
  const order = candidates
    .map((row, at) => ({ row, score: reading.scores[at]! }))
    .sort((a, b) => b.score - a.score || a.row - b.row)
    .slice(0, LECTURA_TOP);
  return {
    catalogVersion: version,
    cold: reading.cold,
    evidence: reading.evidence,
    weights: reading.line ? Array.from(reading.line.weights) : null,
    bias: reading.line?.bias ?? null,
    top: order.map((item) => {
      const catalogId = space.ids[item.row]!;
      return { catalogId, score: Math.round(item.score * 1000) / 1000, saved: saved.has(catalogId) };
    }),
  };
};

/** A stored reading is reused only while both the library and the catalog readings are what it came from. */
export const isFresh = (stored: { libraryVersion: string; catalogVersion: string } | null | undefined, library: string, catalogNow: string) =>
  stored != null && stored.libraryVersion === library && stored.catalogVersion === catalogNow;

/** The person's stored reading for a situation, computed again when the library or the catalog moved. */
export const loadLectura = async (userId: string, situation = SITUATION_SOLO, now = new Date()): Promise<LecturaReading> => {
  const [library, catalogNow, stored] = await Promise.all([
    libraryVersion(userId),
    catalogVersion(),
    db.query.userLectura.findFirst({ where: and(eq(userLectura.userId, userId), eq(userLectura.situation, situation)) }),
  ]);
  if (stored && isFresh(stored, library, catalogNow)) {
    return { cold: stored.cold, evidence: stored.evidence, top: parseTop(stored.top), computedAt: stored.computedAt };
  }
  const fresh = await computeLectura(userId, catalogNow);
  const row = {
    userId,
    situation,
    libraryVersion: library,
    catalogVersion: fresh.catalogVersion,
    evidence: fresh.evidence,
    cold: fresh.cold,
    weights: fresh.weights,
    bias: fresh.bias,
    top: fresh.top.map((item) => [item.catalogId, item.score, item.saved ? 1 : 0]),
    computedAt: now,
  };
  await db
    .insert(userLectura)
    .values(row)
    .onConflictDoUpdate({ target: [userLectura.userId, userLectura.situation], set: row });
  return { cold: fresh.cold, evidence: fresh.evidence, top: fresh.top, computedAt: now };
};
