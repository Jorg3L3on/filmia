import { and, count, desc, eq, gte, inArray, isNotNull, max } from "drizzle-orm";
import { catalog, catalogTone, db, paraTiCandidates, paraTiDeals, paraTiPool, pickEvents, users, type TitleKind } from "@/db";
import { dealFresh, orderWithDeal, parseDealCards } from "@/lib/para-ti/deal";
import { dampedVeins, memoryExclusions, PASSED_DAYS, type MemoryEvent } from "@/lib/para-ti/memory";
import { loadUserAffinity, ownsFilm } from "@/lib/affinity-store";
import { dimensionKeyOf, isNeverShown } from "@/lib/gusto/never-list";
import { moodHintsOf, parsePortrait } from "@/lib/gusto/portrait";
import { veinShelves } from "@/lib/para-ti/shelves";
import { loadUserTaste } from "@/lib/gusto/store";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import type { AntojoId } from "@/lib/para-ti/antojos";
import {
  cardOf,
  countFilterOptions,
  dailySeed,
  dedupeCandidates,
  scoredCandidates,
  type FilterCounts,
  type ParaTiCandidate,
  type ParaTiFilters,
  type ParaTiTitle,
  type RankContext,
} from "@/lib/para-ti/rank";
import { poolAntojo } from "@/lib/para-ti/refresh";
import { ANTOJO_TONE } from "@/lib/tone/antojo-tone";
import { LAUGH_KINDS, scoreToneRules, type ToneProfile } from "@/lib/tone/rules";
import { buildShelves, NEW_WINDOW_DAYS, pickAnchor, type Shelf } from "@/lib/para-ti/shelves";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { getTmdbRelated } from "@/lib/tmdb";
import { parseStoredKeywords, parseStoredPeople } from "@/lib/tonight-store";
import { parseStoredWatchProviders } from "@/lib/watch-providers";

/**
 * Para ti's server reading (FIL-I60-3). The pools are shared, so their parsed rows are kept in
 * memory per instance (10 min, or until the cron writes a newer pool); per request only the
 * person's library, platforms and dismissals are read. No TMDB call except the anchor's
 * «recommendations», which `tmdbFetch` caches for a day.
 */

/** «No me interesa» (FIL-I60-3): a PickEvent of this kind and lens. Hoy reads less_like as a permanent block. */
export const PARA_TI_DISMISS_KIND = "less_like" as const;
export const PARA_TI_LENS = "para-ti";

const CACHE_TTL_MS = 10 * 60 * 1000;

const CANDIDATE_COLUMNS = {
  catalogId: catalog.id,
  tmdbId: catalog.tmdbId,
  kind: catalog.kind,
  name: catalog.name,
  year: catalog.year,
  posterPath: catalog.posterPath,
  posterAmbient: catalog.posterAmbient,
  runtimeMinutes: catalog.runtimeMinutes,
  imdbRating: catalog.imdbRating,
  imdbVotes: catalog.imdbVotes,
  rtScore: catalog.rtScore,
  tmdbGenres: catalog.tmdbGenres,
  tmdbKeywords: catalog.tmdbKeywords,
  tmdbPeople: catalog.tmdbPeople,
  originalLanguage: catalog.originalLanguage,
  watchProvidersMx: catalog.watchProvidersMx,
  availableSince: catalog.availableSince,
  aiTone: {
    laugh: catalogTone.laugh,
    cry: catalogTone.cry,
    fear: catalogTone.fear,
    adrenaline: catalogTone.adrenaline,
    think: catalogTone.think,
    laughKind: catalogTone.laughKind,
    source: catalogTone.source,
  },
} as const;

type CandidateRow = {
  catalogId: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  runtimeMinutes: number | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  rtScore: number | null;
  tmdbGenres: unknown;
  tmdbKeywords: unknown;
  tmdbPeople: unknown;
  originalLanguage: string | null;
  watchProvidersMx: unknown;
  availableSince: Date | null;
  /** Claude's reading (FIL-I62), null when it has not read the title (left join). */
  aiTone: {
    laugh: number | null;
    cry: number | null;
    fear: number | null;
    adrenaline: number | null;
    think: number | null;
    laughKind: string | null;
    source: string | null;
  } | null;
};

/** Claude's tone when it read the title, else the free reader's, computed now from genres and keywords. */
const toneOf = (row: CandidateRow, genres: ParaTiCandidate["genres"], keywords: ParaTiCandidate["keywords"]): ToneProfile => {
  const ai = row.aiTone;
  if (ai && ai.source === "ai" && ai.laugh != null && ai.cry != null && ai.fear != null && ai.adrenaline != null && ai.think != null) {
    return {
      laugh: ai.laugh,
      cry: ai.cry,
      fear: ai.fear,
      adrenaline: ai.adrenaline,
      think: ai.think,
      laughKind: (LAUGH_KINDS as readonly string[]).includes(ai.laughKind ?? "") ? (ai.laughKind as ToneProfile["laughKind"]) : null,
      source: "ai",
    };
  }
  return scoreToneRules({ genres, keywords });
};

const toCandidate = (
  row: CandidateRow,
  pool: { rank: number; voteAverage: number | null; voteCount: number } | null,
): ParaTiCandidate => ({
  catalogId: row.catalogId,
  tmdbId: row.tmdbId,
  kind: row.kind,
  name: row.name,
  year: row.year,
  posterPath: row.posterPath,
  posterAmbient: row.posterAmbient,
  runtimeMinutes: row.runtimeMinutes,
  imdbRating: row.imdbRating,
  imdbVotes: row.imdbVotes,
  rtScore: row.rtScore,
  voteAverage: pool?.voteAverage ?? null,
  voteCount: pool?.voteCount ?? 0,
  poolRank: pool?.rank ?? 50,
  ...(() => {
    const genres = parseStoredTmdbGenres(row.tmdbGenres);
    const keywords = parseStoredKeywords(row.tmdbKeywords);
    return { genres, keywords, tone: toneOf(row, genres, keywords) };
  })(),
  people: parseStoredPeople(row.tmdbPeople),
  originalLanguage: row.originalLanguage,
  providers: parseStoredWatchProviders(row.watchProvidersMx),
  availableSince: row.availableSince,
});

type PoolEntry = ParaTiCandidate & { antojo: AntojoId };

let poolCache: { at: number; version: number; rows: PoolEntry[] } | null = null;

const poolVersion = async () => {
  const [row] = await db.select({ at: max(paraTiPool.fetchedAt) }).from(paraTiPool);
  return row?.at?.getTime() ?? 0;
};

/** Every pool row, parsed: one shared read per instance while the pools do not change. */
const loadPools = async (): Promise<PoolEntry[]> => {
  const version = await poolVersion();
  if (poolCache && poolCache.version === version && Date.now() - poolCache.at < CACHE_TTL_MS) {
    return poolCache.rows;
  }
  const rows = await db
    .select({
      ...CANDIDATE_COLUMNS,
      antojo: paraTiPool.antojo,
      rank: paraTiPool.rank,
      voteAverage: paraTiPool.voteAverage,
      voteCount: paraTiPool.voteCount,
    })
    .from(paraTiPool)
    .innerJoin(catalog, eq(catalog.id, paraTiPool.catalogId))
    .leftJoin(catalogTone, eq(catalogTone.catalogId, paraTiPool.catalogId));
  // A decade slice («reir@1990s», FIL-I61-4) belongs to its antojo; ranking dedupes the overlap.
  const parsed = rows.map((row) => ({ ...toCandidate(row, row), antojo: poolAntojo(row.antojo) }));
  poolCache = { at: Date.now(), version, rows: parsed };
  return parsed;
};

let arrivalsCache: { at: number; rows: ParaTiCandidate[] } | null = null;

/** Catalog rows that arrived on a platform lately (the watch-providers cron stamps `availableSince`). */
const loadArrivals = async (now: Date): Promise<ParaTiCandidate[]> => {
  if (arrivalsCache && Date.now() - arrivalsCache.at < CACHE_TTL_MS) {
    return arrivalsCache.rows;
  }
  const since = new Date(now.getTime() - NEW_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const rows = await db
    .select(CANDIDATE_COLUMNS)
    .from(catalog)
    .leftJoin(catalogTone, eq(catalogTone.catalogId, catalog.id))
    .where(and(isNotNull(catalog.availableSince), gte(catalog.availableSince, since), isNotNull(catalog.posterPath)))
    .orderBy(desc(catalog.availableSince))
    .limit(300);
  const parsed = rows.map((row) => toCandidate(row, null));
  arrivalsCache = { at: Date.now(), rows: parsed };
  return parsed;
};

/**
 * The person's own candidates (FIL-I64-4), parsed once per instance until the nightly run changes
 * them (count + last fetch), like the shared pools. `antojo` null = every antojo (the opening's
 * «Más de …» shelves).
 */
const PERSONAL_CACHE_USERS = 50;
const personalCache = new Map<string, { version: string; at: number; rows: PoolEntry[] }>();

const personalVersion = async (userId: string) => {
  const [row] = await db
    .select({ n: count(), at: max(paraTiCandidates.fetchedAt) })
    .from(paraTiCandidates)
    .where(eq(paraTiCandidates.userId, userId));
  return `${row?.n ?? 0}:${row?.at?.getTime() ?? 0}`;
};

/**
 * The stored deal for one person × antojo (FIL-I64-5), applied to today's ranked candidates: null
 * when there is none or it is stale.
 */
const loadDeal = async (
  userId: string,
  antojo: AntojoId,
  now: Date,
  ranked: readonly ParaTiCandidate[],
  exploreGenres: ReadonlySet<number>,
) => {
  const row = await db.query.paraTiDeals.findFirst({
    where: and(eq(paraTiDeals.userId, userId), eq(paraTiDeals.antojo, antojo)),
  });
  if (!row || !dealFresh({ fetchedAt: row.fetchedAt, portraitAt: row.portraitAt }, now)) return null;
  const cards = parseDealCards(row.cards);
  const byId = new Map(ranked.map((candidate) => [candidate.catalogId, candidate]));
  const explore = new Set(
    exploreGenres.size === 0
      ? []
      : ranked.filter((candidate) => candidate.genres.some((genre) => exploreGenres.has(genre.id))).map((candidate) => candidate.catalogId),
  );
  const order = orderWithDeal(
    ranked.map((candidate) => candidate.catalogId),
    cards,
    explore,
  ).map((id) => byId.get(id)!);
  return { order, reasons: new Map(cards.flatMap((card) => (card.reason ? [[card.catalogId, card.reason] as const] : []))) };
};

const loadPersonal = async (userId: string, antojo: AntojoId | null): Promise<PoolEntry[]> => {
  const version = await personalVersion(userId);
  const hit = personalCache.get(userId);
  let rows = hit && hit.version === version && Date.now() - hit.at < CACHE_TTL_MS ? hit.rows : null;
  if (!rows) {
    const found = version.startsWith("0:")
      ? []
      : await db
          .select({
            ...CANDIDATE_COLUMNS,
            antojo: paraTiCandidates.antojo,
            source: paraTiCandidates.source,
            vein: paraTiCandidates.vein,
            seed: paraTiCandidates.seed,
          })
          .from(paraTiCandidates)
          .innerJoin(catalog, eq(catalog.id, paraTiCandidates.catalogId))
          .leftJoin(catalogTone, eq(catalogTone.catalogId, paraTiCandidates.catalogId))
          .where(eq(paraTiCandidates.userId, userId));
    rows = found.map((row) => ({
      ...toCandidate(row, { rank: 0, voteAverage: null, voteCount: 0 }),
      antojo: poolAntojo(row.antojo),
      source: row.source === "claude" || row.source === "director" ? row.source : "recs",
      vein: row.vein,
      seed: row.seed,
    }));
    personalCache.delete(userId);
    personalCache.set(userId, { version, at: Date.now(), rows });
    while (personalCache.size > PERSONAL_CACHE_USERS) personalCache.delete(personalCache.keys().next().value!);
  }
  return antojo ? rows.filter((row) => row.antojo === antojo) : rows;
};

/** Forget the shared caches (tests, and the fill script). */
export const forgetParaTiCaches = () => {
  poolCache = null;
  arrivalsCache = null;
  personalCache.clear();
};

/**
 * FIL-I65-1 · the lab's view of today's Para ti: every title it could deal this person in any
 * antojo (their own candidates and the shared pools), with a poster, deduped. Filters off.
 */
export const loadParaTiLabCandidates = async (userId: string): Promise<ParaTiCandidate[]> => {
  const [personal, pools] = await Promise.all([loadPersonal(userId, null), loadPools()]);
  return dedupeCandidates([...personal, ...pools]).filter((candidate) => candidate.posterPath);
};

/** «Hoy no» and passed cards (FIL-I64-6), the last PASSED_DAYS. */
const loadMemory = async (userId: string, now: Date): Promise<MemoryEvent[]> => {
  const since = new Date(now.getTime() - PASSED_DAYS * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({ catalogId: pickEvents.catalogId, kind: pickEvents.kind, lens: pickEvents.lens, createdAt: pickEvents.createdAt })
    .from(pickEvents)
    .where(
      and(
        eq(pickEvents.userId, userId),
        inArray(pickEvents.kind, ["not_today", "passed"]),
        gte(pickEvents.createdAt, since),
        isNotNull(pickEvents.catalogId),
      ),
    );
  return rows.flatMap((row) =>
    row.catalogId && (row.kind === "not_today" || row.kind === "passed")
      ? [{ catalogId: row.catalogId, kind: row.kind, lens: row.lens, createdAt: row.createdAt }]
      : [],
  );
};

/** Catalog ids the person dismissed with «No me interesa» (or «Menos así» anywhere): never shown again. */
const loadDismissed = async (userId: string) => {
  const rows = await db
    .select({ catalogId: pickEvents.catalogId })
    .from(pickEvents)
    .where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, PARA_TI_DISMISS_KIND), isNotNull(pickEvents.catalogId)));
  return new Set(rows.flatMap((row) => (row.catalogId ? [row.catalogId] : [])));
};

const loadPlatforms = async (userId: string) => {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true } });
  return parseStoredStreamingPlatforms(user?.streamingPlatforms);
};

type Reader = {
  context: RankContext;
  /** No platforms saved: everything shows, and the page explains (MinePlatformsNotice). */
  noPlatforms: boolean;
  cold: boolean;
  user: Awaited<ReturnType<typeof loadUserAffinity>>;
};

const reader = async (
  userId: string,
  filters: ParaTiFilters,
  now: Date,
  candidates: () => Promise<readonly ParaTiCandidate[]>,
  antojo: AntojoId | null = null,
) => {
  const [user, platforms, dismissed, pool, stored, memory] = await Promise.all([
    loadUserAffinity(userId),
    loadPlatforms(userId),
    loadDismissed(userId),
    candidates(),
    loadUserTaste(userId),
    loadMemory(userId, now),
  ]);
  // «Hoy no» for two weeks, a passed card for three in its antojo (FIL-I64-6).
  const excluded = new Set([...dismissed, ...memoryExclusions(memory, antojo, now)]);
  for (const candidate of pool) {
    // «Nunca me muestres» (FIL-I64-2): a confirmed entry hides its titles from every antojo and shelf.
    if (ownsFilm(user, candidate.kind, candidate.tmdbId) || isNeverShown(stored.neverList, candidate)) {
      excluded.add(candidate.catalogId);
    }
  }
  // «Sí me interesa»: a value the person rejected is never read as «never».
  const rejected = new Set(
    stored.neverList.flatMap((entry) => (entry.state === "rejected" ? [dimensionKeyOf(entry) ?? ""] : [])).filter(Boolean),
  );
  const moodHints = stored.portraitSource === "ai" ? moodHintsOf(parsePortrait(stored.portrait)) : undefined;
  const taste = user.paraTi ? { ...user.paraTi, rejected, moodHints } : null;
  // «Quieres explorar» genres (Claude's portrait, else the rules'): about one card in six (FIL-I64-5).
  const portrait = stored.portraitSource === "ai" ? parsePortrait(stored.portrait) : null;
  const explore = new Set<number>(portrait ? portrait.explore.flatMap((item) => item.genres) : []);
  const result: Reader & { explore: ReadonlySet<number> } = {
    explore,
    context: {
      excluded,
      userPlatforms: platforms,
      filters,
      scorer: taste?.scorer ?? null,
      taste,
      dampedVeins: dampedVeins(memory, now, stored.portraitAt),
      seed: dailySeed(userId, now),
    },
    noPlatforms: platforms.length === 0,
    cold: user.paraTi == null,
    user,
  };
  return { ...result, pool };
};

export type AntojoReading = {
  titles: ParaTiTitle[];
  noPlatforms: boolean;
  cold: boolean;
  /** How many would show with «Solo mis plataformas» off (for the empty state's offer). */
  withAllPlatforms: number;
  /** How many titles match now and per filter option (FIL-I61-1). */
  counts: FilterCounts;
};

/** How many of an antojo's titles one reading returns, ranked, for the shelf (FIL-I61-2). */
export const ANTOJO_LIMIT = 240;

/** One antojo's titles for one person: up to ANTOJO_LIMIT, ranked. */
export const loadAntojoTitles = async (
  userId: string,
  antojo: AntojoId,
  filters: ParaTiFilters,
  now = new Date(),
): Promise<AntojoReading> => {
  const loaded = await reader(
    userId,
    filters,
    now,
    async () => {
      // The person's own candidates first (they win the dedupe), then the shared pool.
      const [personal, pools] = await Promise.all([loadPersonal(userId, antojo), loadPools()]);
      return [...personal, ...pools.filter((row) => row.antojo === antojo)];
    },
    antojo,
  );
  const { noPlatforms, cold, pool } = loaded;
  // A feeling antojo deals by its mood (FIL-I62-1): Reír keeps what makes people laugh.
  const context = { ...loaded.context, toneAxis: ANTOJO_TONE[antojo] ?? null };
  const ranked = scoredCandidates(pool, context);
  // Claude's order and reasons (FIL-I64-5) lead while the deal is fresh; the scorer orders the rest.
  const deal = await loadDeal(userId, antojo, now, ranked, loaded.explore);
  const ordered = deal ? deal.order : ranked;
  const titles = ordered.slice(0, ANTOJO_LIMIT).map((candidate) => {
    const card = cardOf(candidate, context);
    const reason = deal?.reasons.get(candidate.catalogId);
    return reason && card.affinity?.level !== "baja" ? { ...card, reason } : card;
  });
  const counts = countFilterOptions(pool, context);
  return { titles, noPlatforms, cold, withAllPlatforms: counts.onlyMine.off, counts };
};

export type ShelvesReading = { shelves: Shelf[]; noPlatforms: boolean; cold: boolean };

/** The three ready shelves of the opening screen. */
export const loadParaTiShelves = async (userId: string, filters: ParaTiFilters, now = new Date()): Promise<ShelvesReading> => {
  const [arrivals, personal, stored] = await Promise.all([loadArrivals(now), loadPersonal(userId, null), loadUserTaste(userId)]);
  const { context, noPlatforms, cold, user, pool } = await reader(userId, filters, now, async () => [
    ...(await loadPools()),
    ...arrivals,
    ...personal,
  ]);
  const anchor = user.paraTi ? pickAnchor(user.liked, context.seed) : null;
  let related = new Set<number>();
  if (anchor) {
    try {
      const hits = await getTmdbRelated(anchor.tmdbId, anchor.kind, "recommendations");
      related = new Set(hits.map((hit) => hit.tmdbId));
    } catch {
      // Without TMDB the shelf still orders by likeness to the anchor.
    }
  }
  const pools = (pool as PoolEntry[]).filter((row) => !row.source);
  const shelves = buildShelves(
    {
      pool: pools.filter((row) => "antojo" in row),
      joyas: pools.filter((row) => row.antojo === "joya"),
      arrivals,
      anchor,
      related,
      now,
    },
    context,
  );
  // «Más de {veta}» (FIL-I64-4): one shelf per strong vein of the portrait, at most three.
  const portrait = stored.portraitSource === "ai" ? parsePortrait(stored.portrait) : null;
  return { shelves: [...shelves, ...veinShelves(personal, portrait, context)], noPlatforms, cold };
};

/** Whether a catalog row exists (the dismiss action refuses made-up ids). */
export const catalogExists = async (catalogId: string) =>
  (await db.select({ id: catalog.id }).from(catalog).where(inArray(catalog.id, [catalogId])).limit(1)).length > 0;

/**
 * What the deal job sends Claude (FIL-I64-5): one person's best candidates for one antojo by the
 * phase 1 scorer, on every platform (filters apply later, at read time). Cron only.
 */
export const rankedForDeal = async (userId: string, antojo: AntojoId, limit: number, now = new Date()) => {
  const filters: ParaTiFilters = { kind: null, era: null, maxRuntime: null, onlyMine: false, vein: null };
  const loaded = await reader(userId, filters, now, async () => {
    const [personal, pools] = await Promise.all([loadPersonal(userId, antojo), loadPools()]);
    return [...personal, ...pools.filter((row) => row.antojo === antojo)];
  });
  const context = { ...loaded.context, toneAxis: ANTOJO_TONE[antojo] ?? null };
  return { ranked: scoredCandidates(loaded.pool, context).slice(0, limit), cold: loaded.cold };
};
