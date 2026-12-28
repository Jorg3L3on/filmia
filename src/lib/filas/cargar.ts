import { and, desc, eq, gte, inArray, isNotNull, lte, or, sql, type SQL } from "drizzle-orm";
import { catalog, cinemaReleases, db, filmiaListFollows, filmiaListItems, filmiaLists, paraTiPedido } from "@/db";
import type { Platform, TitleKind } from "@/db/enums";
import { loadAffinityLibrary } from "@/lib/affinity-store";
import { catalogIdFor, findOrCreateCatalog } from "@/lib/catalog";
import { cineCastOf } from "@/lib/cine-people";
import { cineDirectorsOf } from "@/lib/cine-directors";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { calidad, suGente, type Candidata, type Insumos, type Persona, type Ruta, type Vista } from "@/lib/filas/armar";
import type { SenalGuardada } from "@/lib/filas/senales";
import { correctedKeys } from "@/lib/gusto/corrections";
import { isNeverShown, KEYWORD_GROUPS } from "@/lib/gusto/never-list";
import { parsePortrait } from "@/lib/gusto/portrait";
import type { StoredTaste } from "@/lib/gusto/store";
import { titleKeyOf } from "@/lib/pide/engine";
import { readStoredSteps, readStoredTitles, stepLabel } from "@/lib/pide/pedidos";
import { readSaga } from "@/lib/saga/store";
import { STREAMING_PLATFORM_TMDB } from "@/lib/streaming-platforms";
import { getTmdbMovieCollection, getTmdbPersonFilmography, getTmdbRelated, isTmdbConfigured } from "@/lib/tmdb";
import { affinityScore, buildAffinityScorer, filmAsTitle } from "@/lib/tonight/affinity";
import { parseStoredKeywords, parseStoredPeople } from "@/lib/tonight-store";
import { withTimeout } from "@/lib/with-timeout";

/**
 * Everything `armarFilas` needs, read from Postgres and TMDB's cache. The catalog is large and
 * shared, so it is read narrow: only what can be watched, only the people this person follows, and
 * the full taste comparison only for the titles that have a chance of being shown.
 */

const POOL_MAX = 5000;
const TASTE_MAX = 800;
const DIA = 24 * 60 * 60 * 1000;
const RELATED_SEEDS = 16;
const PEOPLE_MAX = 12;
const TMDB_WAIT_MS = 6000;
const ROUTES_MAX = 3;

const list = (values: ReadonlyArray<string | number>) => sql.join(values.map((value) => sql`${value}`), sql`, `);
/** A jsonb column as an array, whatever is stored. */
const arrayOf = (column: SQL | typeof catalog.tmdbPeople) => sql`case when jsonb_typeof(${column}) = 'array' then ${column} else '[]'::jsonb end`;
const genreIds = (value: unknown) => parseStoredTmdbGenres(value).map((genre) => genre.id);

export const personasOf = (people: unknown): Persona[] => [
  ...cineDirectorsOf(people).map((person) => ({ ...person, role: "director" as const })),
  ...cineCastOf(people).map((person) => ({ ...person, role: "cast" as const })),
];

export type Biblioteca = Awaited<ReturnType<typeof loadAffinityLibrary>>;

/** What the person watched, as the engine reads it. */
export const vistasOf = (library: Biblioteca): Vista[] =>
  library.rows
    .filter((row) => row.watchedAt != null)
    .map((row) => ({
      id: row.catalogId,
      key: titleKeyOf(row.kind, row.tmdbId),
      name: row.name,
      kind: row.kind,
      posterPath: row.posterPath,
      rating: row.rating,
      stars: row.ratingImplied ? null : row.rating,
      at: row.watchedAt!,
      genres: genreIds(row.tmdbGenres),
      people: personasOf(row.tmdbPeople),
    }));

const onPlatforms = (platforms: readonly Platform[] | null) => {
  const offers = sql`jsonb_array_elements(case when jsonb_typeof(${catalog.watchProvidersMx}->'flatrate') = 'array' then ${catalog.watchProvidersMx}->'flatrate' else '[]'::jsonb end) as oferta`;
  const known = (platforms ?? (Object.keys(STREAMING_PLATFORM_TMDB) as Platform[])).flatMap((platform) => STREAMING_PLATFORM_TMDB[platform].providerIds);
  return sql`exists (select 1 from ${offers} where oferta->>'providerId' in (${list(known.map(String))}))`;
};

type PoolRow = {
  id: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  posterPath: string | null;
  runtimeMinutes: number | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  rtScore: number | null;
  metascore: number | null;
  originalLanguage: string | null;
  availableSince: Date | null;
  genres: unknown;
  gente: unknown;
  marcas: unknown;
};

/** What can be watched, best known first; this year's and what just arrived always make it in. */
const loadPool = async (platforms: readonly Platform[] | null, people: readonly number[], directors: readonly string[], now: Date): Promise<PoolRow[]> => {
  const wanted = or(
    people.length > 0 ? sql`p->>'id' in (${list(people.map(String))})` : undefined,
    directors.length > 0 ? sql`(p->>'role' in ('director', 'creator') and lower(p->>'name') in (${list(directors)}))` : undefined,
  );
  const marks = KEYWORD_GROUPS.superheroes.keywordIds;
  return db
    .select({
      id: catalog.id,
      tmdbId: catalog.tmdbId,
      kind: catalog.kind,
      name: catalog.name,
      year: catalog.year,
      posterPath: catalog.posterPath,
      runtimeMinutes: catalog.runtimeMinutes,
      imdbRating: catalog.imdbRating,
      imdbVotes: catalog.imdbVotes,
      rtScore: catalog.rtScore,
      metascore: catalog.metascore,
      originalLanguage: catalog.originalLanguage,
      availableSince: catalog.availableSince,
      genres: sql<unknown>`(select jsonb_agg(g->'id') from jsonb_array_elements(${arrayOf(sql`${catalog.tmdbGenres}`)}) as g)`,
      gente: wanted ? sql<unknown>`(select jsonb_agg(p) from jsonb_array_elements(${arrayOf(sql`${catalog.tmdbPeople}`)}) as p where ${wanted})` : sql<unknown>`null`,
      marcas: sql<unknown>`(select jsonb_agg(k->'id') from jsonb_array_elements(${arrayOf(sql`${catalog.tmdbKeywords}`)}) as k where k->>'id' in (${list(marks.map(String))}))`,
    })
    .from(catalog)
    .where(and(isNotNull(catalog.posterPath), isNotNull(catalog.watchProvidersMx), onPlatforms(platforms)))
    .orderBy(
      sql`(${catalog.year} >= ${now.getUTCFullYear() - 1} or ${catalog.availableSince} >= ${new Date(now.getTime() - 14 * DIA).toISOString()}::timestamp) desc nulls last`,
      sql`${catalog.imdbVotes} desc nulls last`,
      catalog.id,
    )
    .limit(POOL_MAX);
};

const numbers = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is number => typeof item === "number") : []);

/** How much each of the likeliest titles looks like what the person liked. */
const loadTaste = async (library: Biblioteca, pool: readonly Candidata[], now: Date) => {
  const taste = new Map<string, number>();
  const scorer = buildAffinityScorer(library.library, library.events, now);
  if (!scorer || pool.length === 0) return taste;
  const ids = [...pool].sort((a, b) => calidad(b) - calidad(a)).slice(0, TASTE_MAX).map((title) => title.id);
  const rows = await db
    .select({ id: catalog.id, name: catalog.name, kind: catalog.kind, year: catalog.year, imdbRating: catalog.imdbRating, imdbVotes: catalog.imdbVotes, tmdbGenres: catalog.tmdbGenres, tmdbKeywords: catalog.tmdbKeywords, tmdbPeople: catalog.tmdbPeople, originalLanguage: catalog.originalLanguage })
    .from(catalog)
    .where(inArray(catalog.id, ids));
  for (const { tmdbGenres, tmdbKeywords, tmdbPeople, ...row } of rows) {
    const title = filmAsTitle({ ...row, genres: parseStoredTmdbGenres(tmdbGenres), keywords: parseStoredKeywords(tmdbKeywords), people: parseStoredPeople(tmdbPeople) });
    taste.set(row.id, affinityScore(scorer, title).normalized);
  }
  return taste;
};

/** «Avengers: Doomsday» → «Doomsday»: what comes after the colon, when it stands by itself. */
export const nombreDeEstreno = (name: string) => {
  const after = name.split(":").slice(1).join(":").trim();
  return after.length >= 4 && after.length <= 24 && !/^(parte|part|vol|cap[ií]tulo)\b/i.test(after) ? after : name;
};

/** «Antes de…»: the sagas with a new film coming that the person has begun and not finished. */
const loadRutas = async (seen: ReadonlySet<string>, now: Date): Promise<Ruta[]> => {
  if (!isTmdbConfigured()) return [];
  const day = (at: number) => new Date(at).toISOString().slice(0, 10);
  const releases = await db
    .select({ tmdbId: catalog.tmdbId, name: catalog.name, posterPath: catalog.posterPath, backdropPath: catalog.backdropPath, date: cinemaReleases.mxReleaseDate })
    .from(cinemaReleases)
    .innerJoin(catalog, eq(catalog.id, cinemaReleases.catalogId))
    .where(and(inArray(cinemaReleases.status, ["now", "upcoming"]), eq(catalog.kind, "MOVIE"), gte(cinemaReleases.mxReleaseDate, day(now.getTime() - 21 * DIA)), lte(cinemaReleases.mxReleaseDate, day(now.getTime() + 200 * DIA))))
    .orderBy(desc(cinemaReleases.popularity))
    .limit(24);
  const found = await Promise.all(
    releases.map(async (release) => {
      const saga = await readSaga(release.tmdbId, "MOVIE", getTmdbMovieCollection);
      const parts = (saga?.parts ?? []).filter((part) => part.tmdbId !== release.tmdbId && part.posterPath && part.releaseDate && part.releaseDate < release.date);
      const watched = parts.filter((part) => seen.has(catalogIdFor("MOVIE", part.tmdbId))).length;
      return { release, parts, watched };
    }),
  );
  const routes = found.filter(({ release, parts, watched }) => parts.length >= 2 && watched >= 1 && watched < parts.length && !seen.has(catalogIdFor("MOVIE", release.tmdbId))).slice(0, ROUTES_MAX);
  const taken = new Set<number>();
  const rutas: Ruta[] = [];
  for (const { release, parts, watched } of routes) {
    // Two new films of the same saga make one route.
    if (parts.some((part) => taken.has(part.tmdbId))) continue;
    parts.forEach((part) => taken.add(part.tmdbId));
    await Promise.all(parts.map((part) => findOrCreateCatalog({ tmdbId: part.tmdbId, kind: "MOVIE", name: part.name, originalName: part.originalName, year: part.year, posterPath: part.posterPath })));
    rutas.push({ estreno: release, title: `Antes de ${nombreDeEstreno(release.name)}`, ids: parts.map((part) => catalogIdFor("MOVIE", part.tmdbId)), unseen: parts.length - watched });
  }
  return rutas;
};

const loadAntojos = async (userId: string) =>
  (await db.select().from(paraTiPedido).where(eq(paraTiPedido.userId, userId)).orderBy(desc(paraTiPedido.updatedAt)).limit(6)).flatMap((row) => {
    const label = stepLabel(readStoredSteps(row.steps)[0] ?? "");
    const ids = readStoredTitles(row.titles).map((title) => catalogIdFor(title.kind, title.tmdbId));
    return ids.length > 0 ? [{ id: row.id, label: label.length > 40 ? `${label.slice(0, 39).trimEnd()}…` : label.charAt(0).toUpperCase() + label.slice(1), ids }] : [];
  });

const loadListas = async (userId: string) => {
  const rows = await db
    .select({ slug: filmiaLists.slug, name: filmiaLists.name, catalogId: filmiaListItems.catalogId })
    .from(filmiaListFollows)
    .innerJoin(filmiaLists, eq(filmiaLists.id, filmiaListFollows.listId))
    .innerJoin(filmiaListItems, eq(filmiaListItems.listId, filmiaLists.id))
    .where(and(eq(filmiaListFollows.userId, userId), isNotNull(filmiaLists.publishedAt)))
    .orderBy(desc(filmiaListFollows.followedAt), filmiaListItems.position);
  const bySlug = new Map<string, { slug: string; name: string; ids: string[] }>();
  for (const row of rows) {
    const entry = bySlug.get(row.slug) ?? { slug: row.slug, name: row.name, ids: [] };
    entry.ids.push(row.catalogId);
    bySlug.set(row.slug, entry);
  }
  return [...bySlug.values()].slice(0, 5);
};

export type CargaInput = {
  userId: string;
  now: Date;
  day: string;
  kind: Insumos["kind"];
  /** null: anywhere it streams in Mexico. */
  platforms: readonly Platform[] | null;
  /** Watched, dropped, being watched or dismissed: `M603` keys. */
  excluded: ReadonlySet<string>;
  taste: StoredTaste;
  senales: readonly SenalGuardada[];
};

export const cargarInsumos = async ({ userId, now, day, kind, platforms, excluded, taste, senales }: CargaInput): Promise<Insumos> => {
  const library = await loadAffinityLibrary(userId, now);
  const vistas = vistasOf(library);
  const people = suGente(vistas).slice(0, 20);
  const corrected = correctedKeys(taste.corrections);
  const portrait = taste.portraitSource === "ai" ? parsePortrait(taste.portrait) : null;
  const vetas = (portrait?.veins ?? [])
    .filter((vein) => !corrected.has(`tuyo/vena:${vein.id}`))
    .map((vein) => ({ id: vein.id, name: vein.name, genres: vein.features?.genres ?? [], directors: vein.features?.directors ?? [], decades: vein.features?.decades ?? [] }));
  const directors = [...new Set(vetas.flatMap((veta) => veta.directors.map((name) => name.toLowerCase())))].slice(0, 30);

  const seeds = vistas
    .filter((vista) => (vista.rating ?? 0) >= 8)
    .sort((a, b) => b.rating! - a.rating! || b.at.getTime() - a.at.getTime())
    .slice(0, RELATED_SEEDS);
  const online = isTmdbConfigured();
  const [rows, rutas, antojos, listas, related, films] = await Promise.all([
    loadPool(platforms, people.map((one) => one.id), directors, now),
    withTimeout(loadRutas(new Set(vistas.map((vista) => vista.id)), now).catch(() => []), TMDB_WAIT_MS, []),
    loadAntojos(userId),
    loadListas(userId),
    withTimeout(
      Promise.all(
        (online ? seeds : []).map(async (seed) => {
          const id = Number(seed.key.slice(1));
          const found = await getTmdbRelated(id, seed.kind, "recommendations").catch(() => []);
          return [seed.key, found.map((item) => titleKeyOf(item.kind, item.tmdbId))] as const;
        }),
      ),
      TMDB_WAIT_MS,
      [],
    ),
    withTimeout(
      Promise.all(
        (online ? people.slice(0, PEOPLE_MAX) : []).map(async (one) => {
          const work = await getTmdbPersonFilmography(one.id, one.role === "director" ? "director" : "reparto").catch(() => null);
          const known = (work?.entries ?? []).filter((entry) => !entry.aside).sort((a, b) => b.votes - a.votes).slice(0, 40);
          return [one.id, known.map((entry) => titleKeyOf(entry.kind, entry.tmdbId))] as const;
        }),
      ),
      TMDB_WAIT_MS,
      [],
    ),
  ]);

  const pool: Candidata[] = rows.flatMap((row) => {
    const key = titleKeyOf(row.kind, row.tmdbId);
    const genres = numbers(row.genres);
    const shape = { kind: row.kind, originalLanguage: row.originalLanguage, genres: genres.map((id) => ({ id })), keywords: numbers(row.marcas).map((id) => ({ id })) };
    if (excluded.has(key) || isNeverShown(taste.neverList, shape)) return [];
    return [{ id: row.id, key, kind: row.kind, name: row.name, year: row.year, posterPath: row.posterPath, runtimeMinutes: row.runtimeMinutes, imdb: row.imdbRating, votes: row.imdbVotes, critics: row.rtScore ?? row.metascore, genres, people: personasOf(row.gente), taste: null, since: row.availableSince }];
  });
  const scores = await loadTaste(library, pool, now);
  return {
    now,
    day,
    kind,
    catalogo: pool.map((title) => ({ ...title, taste: scores.get(title.id) ?? null })),
    vistas,
    senales,
    parecidas: new Map(related),
    filmografias: new Map(films),
    rutas,
    vetas,
    antojos,
    listas,
  };
};
