/**
 * FIL-I82-2 · what the person sees of a Filmia list: the shelf in Listas and one list's page with,
 * for each title, where to watch it in Mexico, whether they saw it and whether it is in Quiero ver.
 */
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { catalog, db, listItems, lists, titles, users } from "@/db";
import { WATCHLIST_SLUG } from "@/lib/lists";
import { resolveSagaWhere, type SagaWhereKind } from "@/lib/saga/where-core";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import type { WatchProvidersMxData } from "@/lib/watch-providers";
import { getWatchProvidersForTitle } from "@/lib/watch-providers-cache";
import { filmiaFicha, type FichaCatalogRow, type FilmiaFicha } from "@/lib/filmia-lists/ficha";
import { getFilmiaListBySlug, getPublishedFilmiaLists } from "@/lib/filmia-lists/store";
import type { WatchIds } from "@/lib/provider-links";
import { titleWatchIds } from "@/lib/watch-ids";
import type { Platform } from "@/db/enums";

export const FILMIA_WHERE_NONE_LABEL = "No disponible en México";

export type FilmiaWhere = { kind: SagaWhereKind; label: string; logoUrl: string | null };

/**
 * Where to watch one title in Mexico: the person's platform, another included one, «Renta en …» /
 * «Compra en …», or «No disponible en México». Null only when nobody has looked yet.
 */
export const filmiaWhere = (data: WatchProvidersMxData | null, platforms: readonly Platform[]): FilmiaWhere | null => {
  const where = resolveSagaWhere(data, platforms);
  if (!where) return null;
  return where.kind === "none" ? { ...where, label: FILMIA_WHERE_NONE_LABEL } : where;
};

export const getFilmiaShelf = getPublishedFilmiaLists;

/** The catalog ids the person saw and the ones already in their Quiero ver. */
export const getUserStateFor = async (userId: string, catalogIds: string[]) => {
  if (catalogIds.length === 0) return { seen: new Set<string>(), queued: new Set<string>() };
  const [seenRows, queuedRows] = await Promise.all([
    db
      .select({ catalogId: titles.catalogId })
      .from(titles)
      .where(and(eq(titles.userId, userId), inArray(titles.catalogId, catalogIds), isNotNull(titles.watchedAt))),
    db
      .select({ catalogId: listItems.catalogId })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG), inArray(listItems.catalogId, catalogIds))),
  ]);
  return {
    seen: new Set(seenRows.map((row) => row.catalogId)),
    queued: new Set(queuedRows.map((row) => row.catalogId)),
  };
};

export type FilmiaListTitle = {
  catalogId: string;
  name: string;
  year: number | null;
  kind: "MOVIE" | "SERIES";
  posterPath: string | null;
  note: string | null;
  where: FilmiaWhere | null;
  seen: boolean;
  queued: boolean;
  /** FIL-I87-1 · what the «Fichas» view shows for this title. */
  ficha: FilmiaFicha;
};

const EMPTY_ROW = {
  tmdbId: null,
  originalName: null,
  backdropPath: null,
  runtimeMinutes: null,
  tmdbGenres: [],
  overview: null,
  imdbId: null,
  imdbRating: null,
  rtScore: null,
  metascore: null,
  awards: null,
  tmdbPeople: [],
} satisfies Partial<FichaCatalogRow>;

/** The ficha of one item; an item whose catalog row is missing gets an empty one, never an error. */
const fichaFor = (
  item: Pick<FichaCatalogRow, "kind" | "name">,
  entry: { row: FichaCatalogRow; data: WatchProvidersMxData | null; ids: WatchIds } | undefined,
  platforms: readonly Platform[],
) =>
  entry
    ? filmiaFicha(entry.row, { data: entry.data, platforms, ids: entry.ids })
    : filmiaFicha({ ...EMPTY_ROW, kind: item.kind, name: item.name }, { data: null, platforms });

/** One published list for the person, or null when it does not exist or is a draft. */
export const getFilmiaListForUser = async (slug: string, userId: string) => {
  const list = await getFilmiaListBySlug(slug);
  if (!list) return null;
  const catalogIds = list.items.map((item) => item.catalogId);
  const [providers, user, state] = await Promise.all([
    catalogIds.length
      ? db
          .select({
            catalogId: catalog.id,
            tmdbId: catalog.tmdbId,
            kind: catalog.kind,
            name: catalog.name,
            originalName: catalog.originalName,
            backdropPath: catalog.backdropPath,
            runtimeMinutes: catalog.runtimeMinutes,
            tmdbGenres: catalog.tmdbGenres,
            overview: catalog.overview,
            imdbId: catalog.imdbId,
            imdbRating: catalog.imdbRating,
            rtScore: catalog.rtScore,
            metascore: catalog.metascore,
            awards: catalog.awards,
            tmdbPeople: catalog.tmdbPeople,
            watchProvidersMx: catalog.watchProvidersMx,
            watchProvidersFetchedAt: catalog.watchProvidersFetchedAt,
          })
          .from(catalog)
          .where(inArray(catalog.id, catalogIds))
          // Like the ficha: stored availability, refreshed when stale, looked up once when never checked.
          .then((rows) =>
            // FIL-I87-1 · plus each service's own id (Wikidata, free, cached a week) so a logo opens the title.
            Promise.all(
              rows.map(async (row) => {
                const [providers, ids] = await Promise.all([
                  getWatchProvidersForTitle(row),
                  row.tmdbId ? titleWatchIds(row.kind, row.tmdbId).catch((): WatchIds => ({})) : Promise.resolve<WatchIds>({}),
                ]);
                return { id: row.catalogId, row, data: providers.data, ids };
              }),
            ),
          )
      : Promise.resolve([]),
    db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true } }),
    getUserStateFor(userId, catalogIds),
  ]);
  const platforms = parseStoredStreamingPlatforms(user?.streamingPlatforms);
  const providersBy = new Map(providers.map((entry) => [entry.id, entry]));
  const items: FilmiaListTitle[] = list.items.map((item) => ({
    catalogId: item.catalogId,
    name: item.name,
    year: item.year,
    kind: item.kind,
    posterPath: item.posterPath,
    note: item.note,
    where: filmiaWhere(providersBy.get(item.catalogId)?.data ?? null, platforms),
    seen: state.seen.has(item.catalogId),
    queued: state.queued.has(item.catalogId),
    ficha: fichaFor(item, providersBy.get(item.catalogId), platforms),
  }));
  return {
    id: list.id,
    slug: list.slug,
    name: list.name,
    description: list.description,
    source: list.source,
    saidBy: list.saidBy,
    sourceName: list.sourceName,
    sourceUrl: list.sourceUrl,
    year: list.year,
    items,
    /** FIL-90 · «En mis plataformas» only makes sense once they saved their services. */
    hasPlatforms: platforms.length > 0,
    seenCount: items.filter((item) => item.seen).length,
  };
};

export type FilmiaListView = NonNullable<Awaited<ReturnType<typeof getFilmiaListForUser>>>;
