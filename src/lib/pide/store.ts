import { and, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { catalog, db, listItems, lists, pickEvents, titles, users, type CatalogRow } from "@/db";
import type { Platform, TitleKind } from "@/db/enums";
import { scheduleAfterResponse } from "@/lib/after-response";
import { catalogIdFor, findCatalogByTmdb, findOrCreateCatalog } from "@/lib/catalog";
import { enrichCatalog, ensurePosterAmbient, fillCatalogScore } from "@/lib/catalog-enrich";
import { genreLine } from "@/lib/inicio/marquesina";
import { loadPortraitSource } from "@/lib/gusto/jobs-store";
import { parsePortrait } from "@/lib/gusto/portrait";
import { loadUserTaste } from "@/lib/gusto/store";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { WATCHLIST_SLUG } from "@/lib/list-slugs";
import { NO_DETAILS, titleKeyOf, type PideDeps, type PideDetails, type PideTitle } from "@/lib/pide/engine";
import { streamingPlatformsOf, whereToWatch, type TmdbHit } from "@/lib/pide/match";
import { parseParaTiPrefs } from "@/lib/pide/prefs";
import type { PideContext, PideLibrary } from "@/lib/pide/request";
import type { PideFacts } from "@/lib/pide/wants";
import { isLegacyAmbient } from "@/lib/poster-ambient";
import { matchWatchProviderPlatform, parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { getTmdbDetails, getTmdbRelated, searchTmdbTitles } from "@/lib/tmdb";
import { persistWatchProviders } from "@/lib/watch-providers-cache";
import { fetchMxWatchProviders } from "@/lib/watch-providers-fetch";
import { parseStoredWatchProviders, type WatchProvidersMxData } from "@/lib/watch-providers";
import { withTimeout } from "@/lib/with-timeout";

/**
 * FIL-I66-1 · Para ti's request over Postgres and TMDB: the person's library and sets, the titles
 * that reached their platforms lately, live search and availability, and the catalog rows the
 * rest of Filmia needs (Guardar, Ya la vi, the ficha). FIL-128: the same rows give each card its
 * scores, runtime, genres and poster colour.
 */

const RECENT_DAYS = 60;
const RECENT_MAX = 40;

/** What Claude reads about the person: the «Tu gusto» history plus the veins Claude wrote. */
export const loadPideLibrary = async (userId: string): Promise<PideLibrary> => {
  const [source, taste] = await Promise.all([loadPortraitSource(userId), loadUserTaste(userId)]);
  const portrait = taste.portraitSource === "ai" ? parsePortrait(taste.portrait) : null;
  return {
    input: source.input,
    veins: (portrait?.veins ?? []).map((vein) => ({ name: vein.name, description: vein.description })),
  };
};

/**
 * Keys never proposed again (watched, rated, dropped, following, dismissed) and the saved ones: what
 * is in Quiero ver now. A title taken out of it still belongs to the person, but is not saved.
 */
export const loadPideSets = async (userId: string) => {
  const [own, queued, dismissed, user] = await Promise.all([
    db
      .select({ tmdbId: catalog.tmdbId, kind: catalog.kind, watchedAt: titles.watchedAt, rating: titles.rating, seriesStatus: titles.seriesStatus })
      .from(titles)
      .innerJoin(catalog, eq(catalog.id, titles.catalogId))
      .where(eq(titles.userId, userId)),
    db
      .select({ tmdbId: catalog.tmdbId, kind: catalog.kind })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .innerJoin(catalog, eq(catalog.id, listItems.catalogId))
      .where(and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG))),
    db
      .selectDistinct({ tmdbId: catalog.tmdbId, kind: catalog.kind })
      .from(pickEvents)
      .innerJoin(catalog, eq(catalog.id, pickEvents.catalogId))
      .where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, "less_like"), isNotNull(pickEvents.catalogId))),
    db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true, paraTiPrefs: true } }),
  ]);
  const excluded = new Set<string>();
  for (const row of own) {
    if (row.watchedAt != null || row.rating != null || row.seriesStatus != null) excluded.add(titleKeyOf(row.kind, row.tmdbId));
  }
  const saved = new Set(queued.map((row) => titleKeyOf(row.kind, row.tmdbId)).filter((key) => !excluded.has(key)));
  for (const row of dismissed) excluded.add(titleKeyOf(row.kind, row.tmdbId));
  return { excluded, saved, platforms: parseStoredStreamingPlatforms(user?.streamingPlatforms), prefs: parseParaTiPrefs(user?.paraTiPrefs) };
};

/** Titles that reached the person's platforms in the last two months: Claude cannot know them. */
export const loadRecentArrivals = async (platforms: readonly Platform[], now = new Date()): Promise<PideContext["recent"]> => {
  if (platforms.length === 0) return [];
  const since = new Date(now.getTime() - RECENT_DAYS * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({ name: catalog.name, year: catalog.year, kind: catalog.kind, providers: catalog.watchProvidersMx })
    .from(catalog)
    .where(and(isNotNull(catalog.availableSince), gte(catalog.availableSince, since), isNotNull(catalog.posterPath)))
    .orderBy(desc(catalog.availableSince))
    .limit(400);
  return rows
    .flatMap((row) => {
      const platform = (parseStoredWatchProviders(row.providers)?.flatrate ?? [])
        .map((offer) => matchWatchProviderPlatform(offer))
        .find((match): match is Platform => match != null && platforms.includes(match));
      return platform ? [{ name: row.name, year: row.year, kind: row.kind === "SERIES" ? ("serie" as const) : ("pelicula" as const), platform: PLATFORM_SERVICE_LABEL[platform] }] : [];
    })
    .slice(0, RECENT_MAX);
};

const searchHits = async (query: string, kind: TitleKind): Promise<TmdbHit[]> =>
  (await searchTmdbTitles(query, kind, "es-MX")).map((hit) => ({
    tmdbId: hit.tmdbId,
    kind: hit.kind,
    name: hit.enName,
    originalName: hit.originalName,
    year: hit.year,
    posterPath: hit.posterPath,
    popularity: hit.popularity,
  }));

const genreIdsOf = (genres: unknown) => (Array.isArray(genres) ? genres : []).flatMap((genre: { id?: unknown } | null) => (typeof genre?.id === "number" ? [genre.id] : []));

/** A title that is only being measured waits this long; past it, it is shown as Claude proposed it. */
const FACTS_WAIT_MS = 4000;

/**
 * Runtime and genres to compare with the request (FIL-157): the shared row when it has them, else
 * TMDB's details, the same cached lookup that fills the row afterwards. A title that does not fit
 * leaves no row behind.
 */
export const loadPideFacts = async (title: Pick<PideTitle, "tmdbId" | "kind">): Promise<PideFacts | null> => {
  const row = await findCatalogByTmdb(title.tmdbId, title.kind);
  const known: PideFacts = { runtimeMinutes: row?.runtimeMinutes ?? null, genreIds: genreIdsOf(row?.tmdbGenres) };
  if (known.runtimeMinutes != null && known.genreIds.length > 0) return known;
  const details = await withTimeout(getTmdbDetails(title.tmdbId, title.kind).catch(() => null), FACTS_WAIT_MS, null);
  if (!details) return row ? known : null;
  return { runtimeMinutes: known.runtimeMinutes ?? details.runtimeMinutes ?? null, genreIds: known.genreIds.length > 0 ? known.genreIds : genreIdsOf(details.genres) };
};

/**
 * The outside calls of one request. Availability is remembered per title so the rows written
 * after the answer carry it (the ficha and «Abrir en …» read it).
 */
export const livePideDeps = (sets: Awaited<ReturnType<typeof loadPideSets>>, ask: PideDeps["ask"]) => {
  const seenProviders = new Map<string, WatchProvidersMxData>();
  const deps: PideDeps = {
    ask,
    search: searchHits,
    providers: async (tmdbId, kind) => {
      const data = await fetchMxWatchProviders(tmdbId, kind);
      seenProviders.set(titleKeyOf(kind, tmdbId), data);
      return data;
    },
    excluded: sets.excluded,
    saved: sets.saved,
    platforms: sets.platforms,
    facts: loadPideFacts,
  };
  return { deps, seenProviders };
};

type DetailRow = Pick<CatalogRow, "tmdbGenres" | "runtimeMinutes" | "imdbRating" | "rtScore" | "metascore" | "posterAmbient">;

/** What a card draws, from the shared row. The old indigo reserve is not a poster's colour. */
export const detailsOfRow = (row: DetailRow): PideDetails => ({
  genre: genreLine(Array.isArray(row.tmdbGenres) ? (row.tmdbGenres as Array<{ name: string }>) : []),
  runtimeMinutes: row.runtimeMinutes ?? null,
  imdbRating: row.imdbRating ?? null,
  rtScore: row.rtScore ?? null,
  metascore: row.metascore ?? null,
  posterAmbient: row.posterAmbient && !isLegacyAmbient(row.posterAmbient) ? row.posterAmbient : null,
});

/** A card waits this long for its extras; a slower lookup still finishes and shows on the next visit. */
const DETAILS_WAIT_MS = 7000;

const isBare = (row: CatalogRow) => !row.imdbId && row.runtimeMinutes == null && (!Array.isArray(row.tmdbGenres) || row.tmdbGenres.length === 0);

/**
 * The shared catalog row for a title that is shown, so Guardar, Ya la vi and the ficha find it,
 * and what its card draws (FIL-128). A row nobody filled yet is filled now from TMDB and OMDb, the
 * same lookup a save does, once per film for everyone; one that only lacks its score asks OMDb.
 */
export const settlePideTitle = async (title: PideTitle, providers: ReadonlyMap<string, WatchProvidersMxData>): Promise<PideDetails> => {
  const { row, created } = await findOrCreateCatalog({ tmdbId: title.tmdbId, kind: title.kind, name: title.name, year: title.year, posterPath: title.posterPath });
  const data = providers.get(title.key);
  if (data) await persistWatchProviders(row.id, data).catch(() => undefined);
  const work: Array<Promise<unknown>> = [];
  if (created || isBare(row)) work.push(enrichCatalog(row, created ? {} : { onlyMissing: row as Record<string, unknown> }));
  else {
    if (row.imdbRating == null && row.imdbId) work.push(fillCatalogScore(row));
    if (!row.posterAmbient || isLegacyAmbient(row.posterAmbient)) work.push(ensurePosterAmbient(row));
  }
  if (work.length === 0) return detailsOfRow(row);
  const all = Promise.all(work.map((item) => item.catch(() => undefined)));
  // A slow lookup is not dropped: it finishes once the answer is out.
  scheduleAfterResponse(async () => void (await all));
  await withTimeout(all, DETAILS_WAIT_MS, null);
  return detailsOfRow((await findCatalogByTmdb(title.tmdbId, title.kind)) ?? row);
};

/**
 * Stored titles as they are today (FIL-128): what the catalog learned since (a score, the poster's
 * colour) and whether each one is in Quiero ver now. One query for the whole deck.
 */
export const refreshPideTitles = async (stored: readonly PideTitle[], saved: ReadonlySet<string>): Promise<PideTitle[]> => {
  if (stored.length === 0) return [];
  const ids = stored.map((title) => catalogIdFor(title.kind, title.tmdbId));
  const rows = await db
    .select({
      id: catalog.id,
      tmdbGenres: catalog.tmdbGenres,
      runtimeMinutes: catalog.runtimeMinutes,
      imdbRating: catalog.imdbRating,
      rtScore: catalog.rtScore,
      metascore: catalog.metascore,
      posterAmbient: catalog.posterAmbient,
    })
    .from(catalog)
    .where(inArray(catalog.id, ids));
  const byId = new Map(rows.map((row) => [row.id, row]));
  return stored.map((title) => {
    const row = byId.get(catalogIdFor(title.kind, title.tmdbId));
    const fresh = row ? detailsOfRow(row) : NO_DETAILS;
    return {
      ...title,
      saved: saved.has(title.key),
      genre: fresh.genre ?? title.genre,
      runtimeMinutes: fresh.runtimeMinutes ?? title.runtimeMinutes,
      imdbRating: fresh.imdbRating ?? title.imdbRating,
      rtScore: fresh.rtScore ?? title.rtScore,
      metascore: fresh.metascore ?? title.metascore,
      posterAmbient: fresh.posterAmbient ?? title.posterAmbient,
    };
  });
};

const SEEDS = 6;

/**
 * With the AI switch off: TMDB's «people who liked X also liked» from the person's best-rated
 * titles, checked the same way. The typed words are not read.
 */
export const runPideFallback = async (userId: string, deps: PideDeps, kind: PideContext["kind"]): Promise<PideTitle[]> => {
  const seeds = await db
    .select({ tmdbId: catalog.tmdbId, kind: catalog.kind, name: catalog.name })
    .from(titles)
    .innerJoin(catalog, eq(catalog.id, titles.catalogId))
    .where(and(eq(titles.userId, userId), gte(titles.rating, 8)))
    .orderBy(desc(titles.rating), desc(titles.updatedAt))
    .limit(SEEDS);
  const tally = new Map<string, { hit: TmdbHit; from: string; votes: number }>();
  for (const seed of seeds) {
    const related = await getTmdbRelated(seed.tmdbId, seed.kind, "recommendations").catch(() => []);
    for (const item of related) {
      const key = titleKeyOf(item.kind, item.tmdbId);
      if (deps.excluded.has(key) || (kind !== "all" && item.kind !== kind)) continue;
      const entry = tally.get(key);
      if (entry) entry.votes++;
      else tally.set(key, { hit: { ...item, popularity: item.popularity }, from: seed.name, votes: 1 });
    }
  }
  let rank = 0;
  const ranked = [...tally.values()].sort((a, b) => b.votes - a.votes || b.hit.popularity - a.hit.popularity).slice(0, 24);
  const out: PideTitle[] = [];
  for (const { hit, from } of ranked) {
    const data = await deps.providers(hit.tmdbId, hit.kind).catch(() => null);
    const where = whereToWatch(data, deps.platforms);
    if (!where) continue;
    const key = titleKeyOf(hit.kind, hit.tmdbId);
    const title: PideTitle = {
      key,
      tmdbId: hit.tmdbId,
      kind: hit.kind,
      name: hit.name,
      year: hit.year,
      posterPath: hit.posterPath,
      why: `Porque te gustó ${from}.`,
      where,
      saved: deps.saved.has(key),
      rank: rank++,
      platforms: streamingPlatformsOf(data, deps.platforms),
      ...NO_DETAILS,
    };
    out.push(title);
    if (out.length >= 12) break;
  }
  // The card's extras, all at once: the fallback answers in one go anyway.
  if (deps.details) {
    const read = deps.details;
    await Promise.all(out.map(async (title) => Object.assign(title, (await read(title).catch(() => null)) ?? {})));
  }
  return out;
};
