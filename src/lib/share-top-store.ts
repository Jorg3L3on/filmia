import { and, asc, desc, eq, isNotNull, type SQL } from "drizzle-orm";
import { cache } from "react";
import { catalog, db, listItems, lists, titles, users } from "@/db";
import { topCardVersion } from "@/lib/share-card-version";
import { TOP_COMPARTIDO, topOwnerName } from "@/lib/share-top";
import { sharePath, verifyShareToken } from "@/lib/share-token";

/**
 * «Tu top del año» as a public link and its image may read it (FIL-154). Explicit columns: the first
 * name, the year and ten films with their posters. Never an email, an account id, a rating or a date.
 */
export type SharedTop = {
  year: number;
  /** First name, or null. */
  owner: string | null;
  films: { name: string; posterPath: string | null }[];
};

/** One of the person's own tops, ready for the «Compartir» sheet. */
export type TopParaCompartir = {
  year: number;
  /** `/compartir/top/<token>`. */
  path: string;
  /** Names what the image draws: another version is another image. */
  version: string;
  names: string[];
};

/** Year tops with something in them, newest year first, each cut to its first ten. */
const loadTops = async (where: SQL): Promise<(SharedTop & { listId: string })[]> => {
  const rows = await db
    .select({
      listId: lists.id,
      year: lists.year,
      owner: users.name,
      name: catalog.name,
      posterPath: catalog.posterPath,
    })
    .from(lists)
    .innerJoin(users, eq(users.id, lists.userId))
    .innerJoin(listItems, eq(listItems.listId, lists.id))
    // The same films, in the same order, the owner sees in the app.
    .innerJoin(titles, and(eq(titles.catalogId, listItems.catalogId), eq(titles.userId, lists.userId)))
    .innerJoin(catalog, eq(catalog.id, listItems.catalogId))
    .where(and(eq(lists.kind, "YEAR_TOP"), isNotNull(lists.year), where))
    .orderBy(desc(lists.year), asc(listItems.position), asc(catalog.name));
  const tops = new Map<string, SharedTop & { listId: string }>();
  for (const { listId, year, owner, name, posterPath } of rows) {
    if (year == null) continue;
    const top = tops.get(listId) ?? { listId, year, owner: topOwnerName(owner), films: [] };
    if (top.films.length < TOP_COMPARTIDO) top.films.push({ name, posterPath });
    tops.set(listId, top);
  }
  return [...tops.values()];
};

/** The top a link names; null for a bad token, a list that is not a year top, or one left empty. */
export const getSharedTop = cache(async (token: string): Promise<SharedTop | null> => {
  const id = verifyShareToken("top", token);
  const [top] = id ? await loadTops(eq(lists.id, id)) : [];
  return top ? { year: top.year, owner: top.owner, films: top.films } : null;
});

/** Every top of this person that has films: the years the sheet offers. */
export const getShareableTops = async (userId: string): Promise<TopParaCompartir[]> =>
  (await loadTops(eq(lists.userId, userId))).map((top) => ({
    year: top.year,
    path: sharePath("top", top.listId),
    version: topCardVersion(top),
    names: top.films.map((film) => film.name),
  }));
