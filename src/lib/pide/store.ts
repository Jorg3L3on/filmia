import { and, desc, eq, gte, isNotNull } from "drizzle-orm";
import { catalog, db, pickEvents, titles, users } from "@/db";
import type { Platform, TitleKind } from "@/db/enums";
import { isAdmin } from "@/lib/admin";
import { readAppSettings, writeAppSetting } from "@/lib/ai/store";
import { findOrCreateCatalog } from "@/lib/catalog";
import { scheduleCatalogEnrichment } from "@/lib/catalog-enrich";
import { loadPortraitSource } from "@/lib/gusto/jobs-store";
import { parsePortrait } from "@/lib/gusto/portrait";
import { loadUserTaste } from "@/lib/gusto/store";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { titleKeyOf, type PideDeps, type PideTitle } from "@/lib/pide/engine";
import { whereToWatch, type TmdbHit } from "@/lib/pide/match";
import type { PideContext, PideLibrary } from "@/lib/pide/request";
import { matchWatchProviderPlatform, parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { getTmdbRelated, searchTmdbTitles } from "@/lib/tmdb";
import { persistWatchProviders } from "@/lib/watch-providers-cache";
import { fetchMxWatchProviders } from "@/lib/watch-providers-fetch";
import { parseStoredWatchProviders, type WatchProvidersMxData } from "@/lib/watch-providers";

/**
 * FIL-I66-1 · Para ti's request over Postgres and TMDB: the person's library and sets, the titles
 * that reached their platforms lately, live search and availability, and the catalog rows the
 * rest of Filmia needs (Guardar, Ya la vi, the ficha). Who sees the new Para ti is a setting.
 */

export const PIDE_AUDIENCE_SETTING = "paraTi.pide";
export type PideAudience = "admins" | "everyone";

export const readPideAudience = async (): Promise<PideAudience> =>
  (await readAppSettings([PIDE_AUDIENCE_SETTING])).get(PIDE_AUDIENCE_SETTING) === "everyone" ? "everyone" : "admins";

export const writePideAudience = (audience: PideAudience) => writeAppSetting(PIDE_AUDIENCE_SETTING, audience);

/** The new Para ti: admins first (Jorge tries it), everyone once he flips it. Pure. */
export const pideVisible = (user: { email?: string | null } | null, audience: PideAudience, admins?: string) => isAdmin(user, admins) || audience === "everyone";

export const usesPide = async (user: { email?: string | null } | null) => pideVisible(user, await readPideAudience());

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

/** Keys never proposed again (watched, rated, dropped, following, dismissed) and the saved ones. */
export const loadPideSets = async (userId: string) => {
  const [own, dismissed, user] = await Promise.all([
    db
      .select({ tmdbId: catalog.tmdbId, kind: catalog.kind, watchedAt: titles.watchedAt, rating: titles.rating, seriesStatus: titles.seriesStatus })
      .from(titles)
      .innerJoin(catalog, eq(catalog.id, titles.catalogId))
      .where(eq(titles.userId, userId)),
    db
      .selectDistinct({ tmdbId: catalog.tmdbId, kind: catalog.kind })
      .from(pickEvents)
      .innerJoin(catalog, eq(catalog.id, pickEvents.catalogId))
      .where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, "less_like"), isNotNull(pickEvents.catalogId))),
    db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true } }),
  ]);
  const excluded = new Set<string>();
  const saved = new Set<string>();
  for (const row of own) {
    const key = titleKeyOf(row.kind, row.tmdbId);
    if (row.watchedAt != null || row.rating != null || row.seriesStatus != null) excluded.add(key);
    else saved.add(key);
  }
  for (const row of dismissed) excluded.add(titleKeyOf(row.kind, row.tmdbId));
  return { excluded, saved, platforms: parseStoredStreamingPlatforms(user?.streamingPlatforms) };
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
  };
  return { deps, seenProviders };
};

/** Shared catalog rows for what is shown, so Guardar, Ya la vi and the ficha find them. */
export const ensurePideCatalog = async (shown: readonly PideTitle[], providers: ReadonlyMap<string, WatchProvidersMxData>) => {
  await Promise.all(
    shown.map(async (title) => {
      const { row, created } = await findOrCreateCatalog({ tmdbId: title.tmdbId, kind: title.kind, name: title.name, year: title.year, posterPath: title.posterPath });
      const data = providers.get(title.key);
      if (data) await persistWatchProviders(row.id, data).catch(() => undefined);
      if (created) scheduleCatalogEnrichment(row);
    }),
  );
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
    const where = whereToWatch(await deps.providers(hit.tmdbId, hit.kind).catch(() => null), deps.platforms);
    if (!where) continue;
    const key = titleKeyOf(hit.kind, hit.tmdbId);
    out.push({ key, tmdbId: hit.tmdbId, kind: hit.kind, name: hit.name, year: hit.year, posterPath: hit.posterPath, why: `Porque te gustó ${from}.`, where, saved: deps.saved.has(key), rank: rank++ });
    if (out.length >= 12) break;
  }
  return out;
};
