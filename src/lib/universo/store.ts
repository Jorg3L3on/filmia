import { createId } from "@paralleldrive/cuid2";
import { and, eq, inArray, sql } from "drizzle-orm";
import { catalog, db, pickEvents, users } from "@/db";
import { scheduleAfterResponse } from "@/lib/after-response";
import { buildPersonSearchHref } from "@/lib/person-filmography";
import { runPool } from "@/lib/run-pool";
import {
  parseThreadPeople,
  personRoleFilms,
  personRoleOfThread,
  pickEsenciales,
  PERSON_FULL_MAX,
  todayIso,
  type PersonFilm,
  type ThreadPersonRole,
} from "@/lib/people/core";
import { loadLibraryContext, loadWatchedFilms, platformLabelOf } from "@/lib/people/store";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { getTmdbDetails, getTmdbPersonCredits, isTmdbConfigured } from "@/lib/tmdb";
import { parseStoredTmdbPeople } from "@/lib/tmdb-people";
import {
  bridgeRevealOf,
  buildUniverso,
  closestIsland,
  mostBridges,
  newBridge,
  ROLE_LABEL,
  withPersonNames,
  type BridgeReveal,
  type ClosestIsland,
  type Universo,
  type UniversoFilm,
} from "@/lib/universo/core";
import { isLatinName } from "@/lib/watchlist-credits";
import { withTimeout } from "@/lib/with-timeout";

/**
 * «Tu universo» server side (FIL-I26-4). The people come from `Catalog.tmdbPeople`; «N» (their
 * films in that role) from TMDB's credits, the same cached answers Filmografía reads, within a
 * budget so Perfil never waits on TMDB for long.
 */

const TOTALS_CONCURRENCY = 6;
const TOTAL_BUDGET_MS = 1500;
/** Watched films whose stored people predate the composer: refreshed after the response, a few per visit. */
const COMPOSER_REFRESH_PER_VISIT = 8;

export const loadUniversoFilms = async (userId: string): Promise<UniversoFilm[]> => {
  const rows = await loadWatchedFilms(userId);
  const films = rows.map(({ title, film }) => ({
    catalogId: film.id,
    tmdbId: film.tmdbId,
    name: film.name,
    year: film.year,
    posterPath: film.posterPath,
    watchedAt: title.watchedAt ?? title.createdAt,
    people: parseThreadPeople(film.tmdbPeople),
  }));
  return withPersonNames(films, await loadLatinNames(films));
};

/**
 * TMDB stores some people in their own script (손예진). When any film of the catalog has the same
 * person in Latin letters, that name is the one shown; someone without one keeps theirs.
 */
const loadLatinNames = async (films: readonly UniversoFilm[]) => {
  const ids = [...new Set(films.flatMap((film) => film.people.filter((person) => !isLatinName(person.name)).map((person) => person.id)))];
  const names = new Map<number, string>();
  if (ids.length === 0) {
    return names;
  }
  const people = sql`jsonb_array_elements(case when jsonb_typeof(${catalog.tmdbPeople}) = 'array' then ${catalog.tmdbPeople} else '[]'::jsonb end)`;
  const wanted = sql.join(ids.map((id) => sql`${String(id)}`), sql`, `);
  const rows = await db
    .select({ id: sql<string>`person->>'id'`, name: sql<string>`person->>'name'` })
    .from(sql`${catalog}, ${people} as person`)
    .where(sql`person->>'id' in (${wanted})`)
    .groupBy(sql`1`, sql`2`);
  for (const row of rows) {
    if (row.name && isLatinName(row.name) && !names.has(Number(row.id))) {
      names.set(Number(row.id), row.name.trim());
    }
  }
  return names;
};

/**
 * Rows stored before the composer existed get it after the response (TMDB details, cached), so
 * music bridges (Zimmer) show up without a manual backfill. Never writes an empty list.
 */
const scheduleComposerRefresh = (films: readonly UniversoFilm[]) => {
  if (!isTmdbConfigured()) {
    return;
  }
  const stale = films.filter((film) => !film.people.some((person) => person.role === "composer"));
  if (stale.length === 0) {
    return;
  }
  scheduleAfterResponse(async () => {
    const rows = await db.query.catalog.findMany({
      where: inArray(catalog.id, stale.slice(0, COMPOSER_REFRESH_PER_VISIT).map((film) => film.catalogId)),
      columns: { id: true, tmdbId: true, kind: true, tmdbPeople: true },
    });
    for (const row of rows) {
      try {
        const details = await getTmdbDetails(row.tmdbId, row.kind);
        const hasComposer = details.people.some((person) => person.role === "composer");
        if (hasComposer && parseStoredTmdbPeople(row.tmdbPeople).every((person) => person.role !== "composer")) {
          await db.update(catalog).set({ tmdbPeople: details.people }).where(eq(catalog.id, row.id));
        }
      } catch {
        // Next visit tries again.
      }
    }
  });
};

/**
 * «N» for each person: their films in that role, TMDB within a budget (unknown stays null). The same
 * answer carries their name: `latinNames` collects the ones in Latin letters.
 */
export const loadTotals = async (people: ReadonlyArray<{ id: number; role: ThreadPersonRole }>, latinNames?: Map<number, string>) => {
  const totals = new Map<number, number>();
  if (!isTmdbConfigured() || people.length === 0) {
    return totals;
  }
  const today = todayIso();
  const work = runPool(people, TOTALS_CONCURRENCY, async (person) => {
    try {
      const credits = await getTmdbPersonCredits(person.id);
      totals.set(person.id, personRoleFilms(credits.credits, personRoleOfThread(person.role), today).length);
      if (credits.person.name && isLatinName(credits.person.name)) latinNames?.set(person.id, credits.person.name);
    } catch {
      // Unknown: drawn without a ring.
    }
  });
  await withTimeout(work, TOTAL_BUDGET_MS, undefined);
  return totals;
};

/** What Perfil draws of the map: the first islands, a few people each. */
export const SUMMARY_ISLANDS = 3;
export const SUMMARY_NODES = 6;

export type UniversoView = {
  universo: Universo;
  closest: (ClosestIsland & { next: { name: string; tmdbId: number; platformLabel: string | null } | null }) | null;
};

/**
 * The universe for Perfil. Everyone in two films or more is counted (the rings of the map), and the
 * directors (for «cierra la más chica»). `scope: "summary"` counts only who Perfil draws, so the same
 * person never reads «2» there and «2 de 142» on the full map.
 */
export const loadUniverso = async (userId: string, scope: "summary" | "full"): Promise<UniversoView> => {
  const stored = await loadUniversoFilms(userId);
  scheduleComposerRefresh(stored);
  const draft = buildUniverso(stored);
  const drawn = new Set(draft.islands.slice(0, SUMMARY_ISLANDS).flatMap((island) => island.nodes.slice(0, SUMMARY_NODES)));
  const counted = draft.islands
    .flatMap((island) => island.nodes)
    .filter((node) => node.role === "director" || (node.count >= 2 && (scope === "full" || drawn.has(node))))
    // Who is in more of the person's films first: TMDB answers within a budget.
    .sort((a, b) => b.count - a.count);
  const names = new Map<number, string>();
  const unreadable = new Set(stored.flatMap((film) => film.people.filter((person) => !isLatinName(person.name)).map((person) => person.id)));
  const totals = await loadTotals(
    counted.flatMap((node) => node.personIds.slice(0, 1).map((id) => ({ id, role: node.role }))).slice(0, 30),
    names,
  );
  const films = withPersonNames(stored, new Map([...names].filter(([id]) => unreadable.has(id))));
  // A duo shares its «N»: the first person's count stands for both.
  for (const node of counted) {
    const first = totals.get(node.personIds[0]!);
    for (const id of node.personIds.slice(1)) {
      if (first != null) {
        totals.set(id, first);
      }
    }
  }
  const universo = buildUniverso(films, totals);
  const closest = closestIsland(universo.islands.flatMap((island) => island.nodes));
  if (!closest) {
    return { universo, closest: null };
  }
  const next = await nextFilmOf(userId, closest.node.personIds, new Set(films.map((film) => film.tmdbId)));
  return { universo, closest: { ...closest, next } };
};

/**
 * The films of a person in one role you would go through: all of them when they are few, their
 * «esenciales» otherwise (lo visto cuenta). Release order.
 */
const personPath = (all: readonly PersonFilm[], seenTmdbIds: ReadonlySet<number>) =>
  all.length <= PERSON_FULL_MAX ? [...all] : pickEsenciales(all, seenTmdbIds, new Set());

/** The next film of a director you have not seen yet (what «cierra la más chica» proposes). */
const nextFilmOf = async (userId: string, personIds: readonly number[], seenTmdbIds: ReadonlySet<number>) => {
  if (!isTmdbConfigured()) {
    return null;
  }
  try {
    const [user, credits] = await Promise.all([
      db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true } }),
      withTimeout(getTmdbPersonCredits(personIds[0]!), TOTAL_BUDGET_MS, null),
    ]);
    if (!credits) {
      return null;
    }
    const all = personRoleFilms(credits.credits, "director", todayIso());
    const next = personPath(all, seenTmdbIds).find((film) => !seenTmdbIds.has(film.tmdbId));
    if (!next) {
      return null;
    }
    const film = await db.query.catalog.findFirst({
      where: and(eq(catalog.tmdbId, next.tmdbId), eq(catalog.kind, "MOVIE")),
    });
    const platforms = parseStoredStreamingPlatforms(user?.streamingPlatforms);
    return { name: next.name, tmdbId: next.tmdbId, platformLabel: film ? platformLabelOf(film, platforms) : null };
  } catch {
    return null;
  }
};

export type UniversoPerson = {
  key: string;
  name: string;
  roleLabel: string;
  /** The first film of yours with them («entró con PHM»). */
  firstFilm: string | null;
  count: number;
  total: number | null;
  bridges: number;
  /** A long filmography's «esenciales» (more than 8 films): how many and which. */
  esenciales: { size: number; names: string[] } | null;
  mostBridges: { tmdbId: number; name: string; people: string[]; platformLabel: string | null; runtime: number | null } | null;
  filmographyHref: string | null;
};

/** U3 · a person's sheet: how far you are, their esenciales and the film that opens most bridges. */
export const loadUniversoPerson = async (userId: string, key: string): Promise<UniversoPerson | null> => {
  const personIds = key.split("+").map(Number).filter((id) => Number.isInteger(id) && id > 0);
  if (personIds.length === 0) {
    return null;
  }
  const films = await loadUniversoFilms(userId);
  const universo = buildUniverso(films, new Map(), Number.POSITIVE_INFINITY);
  const node = universo.islands.flatMap((island) => island.nodes).find((item) => item.key === key);
  if (!node) {
    return null;
  }
  const role = node.role;
  const personRole = personRoleOfThread(role);
  const base: UniversoPerson = {
    key,
    name: node.name,
    roleLabel: ROLE_LABEL[role],
    firstFilm: films.find((film) => film.catalogId === node.films[0])?.name ?? null,
    count: node.count,
    total: null,
    bridges: node.bridge ? node.count - 1 : 0,
    esenciales: null,
    mostBridges: null,
    filmographyHref:
      role === "composer"
        ? null
        : buildPersonSearchHref({ personId: personIds[0]!, role: personRole as "director" | "fotografia" | "reparto", name: node.name }),
  };
  if (!isTmdbConfigured()) {
    return base;
  }
  try {
    const [ctx, user] = await Promise.all([
      loadLibraryContext(userId),
      db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true } }),
    ]);
    const credits = await getTmdbPersonCredits(personIds[0]!);
    const all = personRoleFilms(credits.credits, personRole, ctx.today);
    const steps = personPath(all, ctx.seenTmdbIds);
    const unseen = steps.filter((film) => !ctx.seenTmdbIds.has(film.tmdbId)).slice(0, 6);
    const candidates = await Promise.all(
      unseen.map(async (film) => {
        const details = await getTmdbDetails(film.tmdbId, "MOVIE").catch(() => null);
        return {
          tmdbId: film.tmdbId,
          name: film.name,
          releaseDate: film.releaseDate,
          runtime: details?.runtimeMinutes ?? null,
          people: details ? parseThreadPeople(details.people) : [],
        };
      }),
    );
    const universePeople = new Set(films.flatMap((film) => film.people.map((person) => person.id)));
    const best = mostBridges(candidates, personIds, universePeople);
    const bestRow = best
      ? await db.query.catalog.findFirst({ where: and(eq(catalog.tmdbId, best.film.tmdbId), eq(catalog.kind, "MOVIE")) })
      : null;
    const platforms = parseStoredStreamingPlatforms(user?.streamingPlatforms);
    return {
      ...base,
      total: all.length,
      esenciales: all.length > PERSON_FULL_MAX ? { size: steps.length, names: steps.map((film) => film.name) } : null,
      mostBridges: best
        ? {
            tmdbId: best.film.tmdbId,
            name: best.film.name,
            people: best.people.slice(0, 3),
            platformLabel: bestRow ? platformLabelOf(bestRow, platforms) : null,
            runtime: candidates.find((item) => item.tmdbId === best.film.tmdbId)?.runtime ?? null,
          }
        : null,
    };
  } catch {
    return base;
  }
};

export type { BridgeReveal } from "@/lib/universo/core";

/**
 * U4 · after «Vi esto»: did the film just seen make a bridge (someone already in a film of yours
 * by another director)? Each person is revealed once (`universo_bridge`).
 */
export const bridgeAfterWatch = async (userId: string, cardId: string): Promise<BridgeReveal | null> => {
  const films = await loadUniversoFilms(userId);
  const ownedTitle = await db.query.titles.findFirst({
    where: (table, { and: both, eq: equals, or }) => both(equals(table.userId, userId), or(equals(table.id, cardId), equals(table.catalogId, cardId))),
    columns: { catalogId: true },
  });
  const seen = films.find((film) => film.catalogId === (ownedTitle?.catalogId ?? cardId));
  if (!seen) {
    return null;
  }
  const shown = await db.query.pickEvents.findMany({
    where: and(eq(pickEvents.userId, userId), eq(pickEvents.kind, "universo_bridge")),
    columns: { lens: true },
  });
  const already = new Set(shown.flatMap((event) => (event.lens?.startsWith("universo:") ? [Number(event.lens.slice(9))] : [])));
  const found = newBridge(seen, films.filter((film) => film !== seen), already);
  if (!found) {
    return null;
  }
  await db.insert(pickEvents).values({
    id: createId(),
    userId,
    titleId: null,
    catalogId: seen.catalogId,
    kind: "universo_bridge",
    lens: `universo:${found.person.id}`,
    createdAt: new Date(),
  });
  const totals = await loadTotals([{ id: found.person.id, role: found.person.role }]);
  return bridgeRevealOf(seen, found, totals.get(found.person.id) ?? null);
};
