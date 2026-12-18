/**
 * FIL-IDEA45 · Listas de Filmia, database side. Lists have no personal owner; everyone reads the
 * published ones, only /admin writes. Callers check the admin before writing.
 */
import { and, asc, count, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { catalog, db, filmiaListItems, filmiaLists, type FilmiaList } from "@/db";
import { validateFilmiaListMeta, type FilmiaListMeta } from "@/lib/filmia-lists/core";

export type FilmiaListSummary = FilmiaList & {
  itemCount: number;
  posters: Array<{ catalogId: string; name: string; posterPath: string | null }>;
};

/** Published lists, newest first, with their title count and first three posters. */
export const getPublishedFilmiaLists = async (): Promise<FilmiaListSummary[]> => {
  const rows = await db
    .select()
    .from(filmiaLists)
    .where(isNotNull(filmiaLists.publishedAt))
    .orderBy(desc(filmiaLists.publishedAt), asc(filmiaLists.slug));
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [counts, items] = await Promise.all([
    db
      .select({ listId: filmiaListItems.listId, n: count() })
      .from(filmiaListItems)
      .where(and(inArray(filmiaListItems.listId, ids), eq(filmiaListItems.pending, false)))
      .groupBy(filmiaListItems.listId),
    db
      .select({
        listId: filmiaListItems.listId,
        catalogId: catalog.id,
        name: catalog.name,
        posterPath: catalog.posterPath,
      })
      .from(filmiaListItems)
      .innerJoin(catalog, eq(catalog.id, filmiaListItems.catalogId))
      .where(and(inArray(filmiaListItems.listId, ids), eq(filmiaListItems.pending, false)))
      .orderBy(asc(filmiaListItems.position)),
  ]);
  const countBy = new Map(counts.map((row) => [row.listId, row.n]));
  return rows.map((row) => ({
    ...row,
    itemCount: countBy.get(row.id) ?? 0,
    posters: items
      .filter((item) => item.listId === row.id)
      .slice(0, 3)
      .map(({ catalogId, name, posterPath }) => ({ catalogId, name, posterPath })),
  }));
};

/** One list by slug with its titles in order. Drafts only when `includeDrafts` (the admin). */
export const getFilmiaListBySlug = async (slug: string, { includeDrafts = false } = {}) => {
  const list = await db.query.filmiaLists.findFirst({ where: eq(filmiaLists.slug, slug) });
  if (!list || (!list.publishedAt && !includeDrafts)) return null;
  const items = await db
    .select({
      catalogId: catalog.id,
      name: catalog.name,
      year: catalog.year,
      kind: catalog.kind,
      posterPath: catalog.posterPath,
      watchProvidersMx: catalog.watchProvidersMx,
      position: filmiaListItems.position,
      note: filmiaListItems.note,
      pending: filmiaListItems.pending,
    })
    .from(filmiaListItems)
    .innerJoin(catalog, eq(catalog.id, filmiaListItems.catalogId))
    .where(
      includeDrafts
        ? eq(filmiaListItems.listId, list.id)
        : and(eq(filmiaListItems.listId, list.id), eq(filmiaListItems.pending, false)),
    )
    .orderBy(asc(filmiaListItems.position));
  return { ...list, items };
};

/** Every list, drafts too, for /admin. */
export const getAllFilmiaLists = () => db.query.filmiaLists.findMany({ orderBy: [desc(filmiaLists.updatedAt)] });

/**
 * Writes a list and replaces its titles (in the given order). Used by the demo seed now and by the
 * /admin editor later. Refuses a «lo dijo» without person, source and https link.
 */
export const upsertFilmiaList = async (
  input: FilmiaListMeta & {
    id: string;
    slug: string;
    description?: string | null;
    year?: number | null;
    publishedAt: Date | null;
    catalogIds: string[];
    /** Titles still «por confirmar» (FIL-I82-5): saved, but never shown in Listas. */
    pendingIds?: readonly string[];
  },
) => {
  const problems = validateFilmiaListMeta(input);
  if (problems.length) throw new Error(problems.join(" "));
  const values = {
    slug: input.slug,
    name: input.name.trim(),
    description: input.description ?? null,
    source: input.source,
    saidBy: input.source === "DIJO" ? input.saidBy!.trim() : null,
    sourceName: input.source === "DIJO" ? input.sourceName!.trim() : null,
    sourceUrl: input.source === "DIJO" ? input.sourceUrl!.trim() : null,
    year: input.year ?? null,
    publishedAt: input.publishedAt,
  };
  await db
    .insert(filmiaLists)
    .values({ id: input.id, ...values })
    .onConflictDoUpdate({ target: filmiaLists.id, set: values });
  await db.delete(filmiaListItems).where(eq(filmiaListItems.listId, input.id));
  const unique = [...new Set(input.catalogIds)];
  const pending = new Set(input.pendingIds ?? []);
  if (unique.length) {
    await db
      .insert(filmiaListItems)
      .values(unique.map((catalogId, position) => ({ listId: input.id, catalogId, position, pending: pending.has(catalogId) })));
  }
  return input.id;
};
