"use server";

import { createId } from "@paralleldrive/cuid2";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { catalog, db, listItems, lists, titles } from "@/db";
import { mxToday } from "@/lib/cine-core";
import { FIRST_TOP_YEAR, yearTopError, yearTopName, yearTopSlug } from "@/lib/cine-top";
import { MAS_DEL_ANO_PAGINAS, siguientePagina } from "@/lib/inicio/mejor-editar";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { requireUserId } from "@/lib/session";
import { discoverTmdb, searchTmdb } from "@/lib/tmdb";
import { ensureOwnTitleFor } from "@/lib/title-writes";
import { readListUndo } from "@/lib/list-undo";
import { WATCHLIST_SLUG } from "@/lib/list-slugs";
import { putBackOnWatchlistFor, takeOffWatchlistFor } from "@/lib/watchlist-writes";
import { undoSeenFromParaTi } from "@/app/actions/para-ti";

export type SaveYearTopResult = { ok: true; listId: string } | { ok: false; error: string };

/**
 * «Lo mejor de {año}» (FIL-I17-5): one YEAR_TOP list per user and year, replaced as a whole in
 * the given order. Only movies of that release year the user saw, any number of them (FIL-I89) — checked here,
 * not trusted from the sheet.
 */
export const saveYearTop = async (year: number, titleIds: string[]): Promise<SaveYearTopResult> => {
  const userId = await requireUserId();
  const currentYear = Number(mxToday().slice(0, 4));
  if (!Number.isInteger(year) || year < FIRST_TOP_YEAR || year > currentYear) {
    return { ok: false, error: "Año no válido." };
  }

  const picks =
    titleIds.length > 0
      ? await db
          .select({
            titleId: titles.id,
            catalogId: titles.catalogId,
            watchedAt: titles.watchedAt,
            year: catalog.year,
            kind: catalog.kind,
          })
          .from(titles)
          .innerJoin(catalog, eq(catalog.id, titles.catalogId))
          .where(and(eq(titles.userId, userId), inArray(titles.id, titleIds)))
      : [];
  const error = yearTopError(
    year,
    titleIds,
    picks.map((pick) => ({ titleId: pick.titleId, watched: pick.watchedAt != null, year: pick.year, kind: pick.kind })),
  );
  if (error) {
    return { ok: false, error };
  }
  // yearTopError checked every id is one of the user's titles.
  const catalogByTitle = new Map(picks.map((pick) => [pick.titleId, pick.catalogId]));

  const slug = yearTopSlug(year);
  const existing = await db.query.lists.findFirst({
    where: and(eq(lists.userId, userId), eq(lists.slug, slug)),
    columns: { id: true, kind: true },
  });
  if (existing && existing.kind !== "YEAR_TOP") {
    return { ok: false, error: "Ya tienes una lista con ese nombre." };
  }

  const listId = existing?.id ?? createId();
  const now = new Date();
  const head = existing
    ? db.update(lists).set({ updatedAt: now }).where(eq(lists.id, listId))
    : db.insert(lists).values({
        id: listId,
        userId,
        name: yearTopName(year),
        description: `Mis películas favoritas estrenadas en ${year}.`,
        kind: "YEAR_TOP",
        slug,
        year,
        createdAt: now,
        updatedAt: now,
      });
  await db.batch([
    head,
    db.delete(listItems).where(eq(listItems.listId, listId)),
    ...(titleIds.length > 0
      ? [
          db.insert(listItems).values(
            titleIds.map((titleId, position) => ({
              listId,
              catalogId: catalogByTitle.get(titleId)!,
              addedByUserId: userId,
              position,
              addedAt: now,
            })),
          ),
        ]
      : []),
  ]);

  refreshAfterSave();
  return { ok: true, listId };
};

/**
 * A film of the year as «Más de {año}» lists it; `titleId` is the person's own Title when they have
 * a watched one, `enQuieroVer` says it waits in their Quiero ver (FIL-158).
 */
export type MasDelAnoFilm = { tmdbId: number; name: string; originalName: string | null; year: number | null; posterPath: string | null; titleId: string | null; enQuieroVer: boolean };
export type MasDelAnoResult = { ok: true; films: MasDelAnoFilm[]; next: number | null } | { ok: false; error: string };

const validYear = (year: unknown): year is number => {
  const currentYear = Number(mxToday().slice(0, 4));
  return typeof year === "number" && Number.isInteger(year) && year >= FIRST_TOP_YEAR && year <= currentYear;
};

/**
 * «Más de {año}» (FIL-I90-1): the year's films, the most popular first, one TMDB page a call as
 * the person scrolls. Each carries the person's watched Title when they have one, so the sheet can
 * say «Es tu número N» or offer «Agregar».
 */
export const masDelAno = async (year: number, page: number): Promise<MasDelAnoResult> => {
  const userId = await requireUserId();
  if (!validYear(year)) return { ok: false, error: "Año no válido." };
  if (!Number.isInteger(page) || page < 1 || page > MAS_DEL_ANO_PAGINAS) return { ok: false, error: "Página no válida." };
  let found;
  try {
    found = await discoverTmdb({ year, sortBy: "popularity.desc", page });
  } catch {
    return { ok: false, error: "No pudimos cargar más películas. Intenta de nuevo." };
  }
  return {
    ok: true,
    films: await conTitulo(userId, found),
    next: siguientePagina(page, found.length),
  };
};

/** Marks each film with the person's own watched Title, when they have one, and with whether it is in their Quiero ver. */
const conTitulo = async (userId: string, found: { tmdbId: number; name: string; originalName: string | null; year: number | null; posterPath: string | null }[]): Promise<MasDelAnoFilm[]> => {
  if (found.length === 0) return [];
  const ofThese = and(eq(catalog.kind, "MOVIE"), inArray(catalog.tmdbId, found.map((film) => film.tmdbId)));
  const [own, queued] = await Promise.all([
    db
      .select({ tmdbId: catalog.tmdbId, titleId: titles.id })
      .from(titles)
      .innerJoin(catalog, eq(catalog.id, titles.catalogId))
      .where(and(eq(titles.userId, userId), isNotNull(titles.watchedAt), ofThese)),
    db
      .select({ tmdbId: catalog.tmdbId })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .innerJoin(catalog, eq(catalog.id, listItems.catalogId))
      .where(and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG), ofThese)),
  ]);
  const enCola = new Set(queued.map((row) => row.tmdbId));
  const titleByTmdb = new Map(own.map((row) => [row.tmdbId, row.titleId]));
  return found.map((film) => ({ tmdbId: film.tmdbId, name: film.name, originalName: film.originalName, year: film.year, posterPath: film.posterPath, titleId: titleByTmdb.get(film.tmdbId) ?? null, enQuieroVer: enCola.has(film.tmdbId) }));
};

/**
 * The search box of «Agregar película» (FIL-I90-2): TMDB's search narrowed to the year, so a film
 * is found whether or not its page of «Más de {año}» has loaded; seen and unseen come together.
 */
export const buscarDelAno = async (year: number, query: string): Promise<MasDelAnoResult> => {
  const userId = await requireUserId();
  if (!validYear(year)) return { ok: false, error: "Año no válido." };
  const text = typeof query === "string" ? query.trim().slice(0, 100) : "";
  if (text === "") return { ok: true, films: [], next: null };
  let found;
  try {
    found = await searchTmdb(text, "MOVIE", year);
  } catch {
    return { ok: false, error: "No pudimos buscar. Intenta de nuevo." };
  }
  // TMDB's `year` filter is loose around the edges: keep only that release year.
  const ofYear = found.filter((film) => film.year === year);
  return { ok: true, films: await conTitulo(userId, ofYear), next: null };
};

/** `cola`: it was in Quiero ver and left it; hand it to `deshacerLaVi` to put it back in its place. */
export type VistaResult = { ok: true; titleId: string; created: boolean; cola: string | null } | { ok: false; error: string };

/**
 * «La vi» on a film of «Más de {año}»: it becomes a watched Title (no date, the diary skips it) and
 * takes the next place of the top — `order` is the top the sheet shows. If the top refuses it, the
 * watched mark goes back. Once seen it leaves Quiero ver, as everywhere else (FIL-158).
 */
export const laViEnTop = async (year: number, film: { tmdbId: number; name: string; originalName: string | null; year: number | null; posterPath: string | null }, order: string[]): Promise<VistaResult> => {
  const userId = await requireUserId();
  if (!validYear(year)) return { ok: false, error: "Año no válido." };
  if (!Number.isInteger(film?.tmdbId) || film.tmdbId <= 0 || typeof film.name !== "string" || !Array.isArray(order)) return { ok: false, error: "Película no válida." };
  const { titleId, created } = await ensureOwnTitleFor(userId, { tmdbId: film.tmdbId, kind: "MOVIE", name: film.name, originalName: film.originalName, year: film.year, posterPath: film.posterPath });
  const now = new Date();
  const [marked] = await db
    .update(titles)
    .set({ watchedAt: now, watchedUndated: true, updatedAt: now })
    .where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.watchedAt)))
    .returning({ id: titles.id });
  const saved = await saveYearTop(year, [...order, titleId]);
  if (!saved.ok) {
    if (marked) await undoSeenFromParaTi(titleId, created);
    return { ok: false, error: saved.error };
  }
  // The top is saved already: a failure here only leaves the film in Quiero ver too.
  const { undo } = await takeOffWatchlistFor(userId, titleId).catch(() => ({ undo: null }));
  return { ok: true, titleId, created, cola: undo };
};

/** «Deshacer» of «La vi»: the top without that film (`order`), and the film not seen again, as it was: in Quiero ver if it came from there. */
export const deshacerLaVi = async (year: number, titleId: string, created: boolean, order: string[], cola: string | null = null): Promise<{ ok: true } | { ok: false; error: string }> => {
  const userId = await requireUserId();
  if (!Array.isArray(order) || order.includes(titleId)) return { ok: false, error: "Orden no válido." };
  const saved = await saveYearTop(year, order);
  if (!saved.ok) return { ok: false, error: saved.error };
  const undone = await undoSeenFromParaTi(titleId, created);
  if (!undone.ok) return undone;
  const row = typeof cola === "string" ? readListUndo(cola, userId) : null;
  if (row) await putBackOnWatchlistFor(userId, row).catch(() => undefined);
  return { ok: true };
};
