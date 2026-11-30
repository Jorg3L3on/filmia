import { and, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { catalog, catalogDna, db, pickEvents, users } from "@/db";
import { DNA_SCHEMA_VERSION } from "@/lib/adn/traits";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { isNeverShown } from "@/lib/gusto/never-list";
import { loadUserTaste } from "@/lib/gusto/store";
import { loadLectura, SITUATION_SOLO } from "@/lib/lectura/store";
import type { SessionCandidate } from "@/lib/sesion/engine";
import { matchWatchProviderPlatform, parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { parseStoredKeywords } from "@/lib/tonight-store";
import { parseStoredWatchProviders } from "@/lib/watch-providers";
import type { Platform } from "@/db/enums";

/**
 * FIL-I65-4 · the person's candidates for a session, from the whole catalog (never mood lists):
 * La lectura's best titles they have not watched or dismissed, with the never list as a hard
 * filter; titles on their platforms first and the rest behind «todas»; a slice of recent
 * arrivals and the saved titles on their platforms (flagged). Compact: no field of anyone else's
 * library, only catalog facts, the ADN traits and La lectura's score.
 */

export const ON_MINE = 450;
export const ELSEWHERE = 250;
export const RECENT = 40;
/** Arrived on a platform within this many days. */
export const RECENT_DAYS = 90;
/** «No me interesa» anywhere hides a title for good (as Hoy reads it). */
const DISMISS_KIND = "less_like";

export type SessionPayload = {
  candidates: SessionCandidate[];
  cold: boolean;
  noPlatforms: boolean;
  evidence: number;
};

const platformOf = (providers: unknown, mine: readonly Platform[]) => {
  const offers = parseStoredWatchProviders(providers)?.flatrate ?? [];
  const platforms = offers.flatMap((offer) => {
    const platform = matchWatchProviderPlatform(offer);
    return platform ? [platform] : [];
  });
  const own = platforms.find((platform) => mine.includes(platform)) ?? null;
  return { platform: own ?? platforms[0] ?? null, onMine: own != null };
};

export const loadSessionCandidates = async (userId: string, now = new Date()): Promise<SessionPayload> => {
  const since = new Date(now.getTime() - RECENT_DAYS * 24 * 60 * 60 * 1000);
  const [reading, user, dismissedRows, taste, recentRows] = await Promise.all([
    loadLectura(userId, SITUATION_SOLO, now),
    db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true } }),
    db
      .select({ catalogId: pickEvents.catalogId })
      .from(pickEvents)
      .where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, DISMISS_KIND), isNotNull(pickEvents.catalogId))),
    loadUserTaste(userId),
    db
      .select({ id: catalog.id })
      .from(catalog)
      .where(and(isNotNull(catalog.availableSince), gte(catalog.availableSince, since), isNotNull(catalog.posterPath)))
      .orderBy(desc(catalog.availableSince))
      .limit(300),
  ]);
  const mine = parseStoredStreamingPlatforms(user?.streamingPlatforms);
  const dismissed = new Set(dismissedRows.flatMap((row) => (row.catalogId ? [row.catalogId] : [])));
  const scored = new Map(reading.top.map((item) => [item.catalogId, item]));
  const lowest = reading.top.length > 0 ? reading.top[reading.top.length - 1]!.score : 0;
  const recentIds = new Set(recentRows.map((row) => row.id));
  const ids = [...new Set([...reading.top.map((item) => item.catalogId), ...recentIds])].filter((id) => !dismissed.has(id));
  if (ids.length === 0) return { candidates: [], cold: reading.cold, noPlatforms: mine.length === 0, evidence: reading.evidence };

  const rows = await db
    .select({
      id: catalog.id,
      tmdbId: catalog.tmdbId,
      kind: catalog.kind,
      name: catalog.name,
      year: catalog.year,
      runtimeMinutes: catalog.runtimeMinutes,
      posterPath: catalog.posterPath,
      posterAmbient: catalog.posterAmbient,
      imdbRating: catalog.imdbRating,
      imdbVotes: catalog.imdbVotes,
      rtScore: catalog.rtScore,
      originalLanguage: catalog.originalLanguage,
      tmdbGenres: catalog.tmdbGenres,
      tmdbKeywords: catalog.tmdbKeywords,
      watchProvidersMx: catalog.watchProvidersMx,
      traits: catalogDna.traits,
      schemaVersion: catalogDna.schemaVersion,
    })
    .from(catalog)
    .leftJoin(catalogDna, eq(catalogDna.catalogId, catalog.id))
    .where(inArray(catalog.id, ids));

  const all: SessionCandidate[] = rows.flatMap((row) => {
    const shape = {
      kind: row.kind,
      originalLanguage: row.originalLanguage,
      genres: parseStoredTmdbGenres(row.tmdbGenres),
      keywords: parseStoredKeywords(row.tmdbKeywords),
    };
    if (isNeverShown(taste.neverList, shape)) return [];
    const item = scored.get(row.id);
    const where = platformOf(row.watchProvidersMx, mine);
    return [
      {
        id: row.id,
        tmdbId: row.tmdbId,
        kind: row.kind,
        name: row.name,
        year: row.year,
        runtimeMinutes: row.runtimeMinutes,
        posterPath: row.posterPath,
        posterAmbient: row.posterAmbient,
        imdbRating: row.imdbRating,
        rtScore: row.rtScore,
        platform: where.platform,
        onMine: mine.length === 0 ? where.platform != null : where.onMine,
        saved: item?.saved ?? false,
        recent: recentIds.has(row.id),
        known: Math.round(Math.log10((row.imdbVotes ?? 0) + 10) * 100) / 100,
        traits: row.schemaVersion === DNA_SCHEMA_VERSION ? row.traits : null,
        base: item?.score ?? lowest,
      },
    ];
  });
  const best = (list: SessionCandidate[]) => [...list].sort((a, b) => b.base - a.base || a.id.localeCompare(b.id));
  const onMine = best(all.filter((item) => item.onMine && !item.recent));
  const elsewhere = best(all.filter((item) => !item.onMine && !item.recent && !item.saved));
  const recent = best(all.filter((item) => item.recent));
  const chosen = [...onMine.slice(0, ON_MINE), ...elsewhere.slice(0, ELSEWHERE), ...recent.slice(0, RECENT)];
  return { candidates: chosen, cold: reading.cold, noPlatforms: mine.length === 0, evidence: reading.evidence };
};
