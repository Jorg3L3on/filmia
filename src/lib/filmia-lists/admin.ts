/**
 * FIL-I82-4 · the /admin editor of Filmia's lists: save a draft, publish, unpublish and search the
 * catalog for titles. Every function takes the session user and refuses anyone who is not the
 * admin, so the server actions stay thin.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, filmiaLists } from "@/db";
import { isAdmin } from "@/lib/admin";
import { searchStoredCatalog } from "@/lib/catalog-search-db";
import { validateFilmiaListMeta, type FilmiaListSource } from "@/lib/filmia-lists/core";
import { pendingPublishProblem } from "@/lib/filmia-lists/draft";
import { upsertFilmiaList } from "@/lib/filmia-lists/store";

export type FilmiaListAdminResult = { ok: true; id: string; slug: string } | { ok: false; problems: string[] };

export type FilmiaListDraft = {
  /** Empty for a new list. */
  id?: string | null;
  name: string;
  description?: string | null;
  source: FilmiaListSource;
  saidBy?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  year?: number | null;
  catalogIds: string[];
  /** Titles still «por confirmar» from Claude's draft (FIL-I82-5). */
  pendingIds?: string[];
};

type AdminUser = { email?: string | null } | null | undefined;

const NOT_ADMIN: FilmiaListAdminResult = { ok: false, problems: ["Solo el admin puede editar las listas de Filmia."] };

/** «Las favoritas de 2025» → «las-favoritas-de-2025». */
export const slugifyFilmiaList = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "") || "lista";

const freeSlug = async (name: string) => {
  const base = slugifyFilmiaList(name);
  for (let n = 1; n < 50; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const taken = await db.query.filmiaLists.findFirst({ where: eq(filmiaLists.slug, slug), columns: { id: true } });
    if (!taken) return slug;
  }
  return `${base}-${randomUUID().slice(0, 8)}`;
};

/**
 * Saves a list and its titles in order. A new list is a draft; an existing one keeps whether it was
 * published. Refuses a «lo dijo» without person, source and https link.
 */
export const saveFilmiaListAsAdmin = async (user: AdminUser, draft: FilmiaListDraft): Promise<FilmiaListAdminResult> => {
  if (!isAdmin(user)) return NOT_ADMIN;
  const problems = validateFilmiaListMeta(draft);
  if (problems.length) return { ok: false, problems };
  const existing = draft.id
    ? await db.query.filmiaLists.findFirst({ where: eq(filmiaLists.id, draft.id) })
    : undefined;
  if (draft.id && !existing) return { ok: false, problems: ["Esa lista ya no existe."] };
  const id = existing?.id ?? randomUUID();
  const slug = existing?.slug ?? (await freeSlug(draft.name));
  await upsertFilmiaList({
    id,
    slug,
    name: draft.name,
    description: draft.description?.trim() || null,
    source: draft.source,
    saidBy: draft.saidBy,
    sourceName: draft.sourceName,
    sourceUrl: draft.sourceUrl,
    year: draft.year ?? null,
    publishedAt: existing?.publishedAt ?? null,
    catalogIds: draft.catalogIds,
    pendingIds: (draft.pendingIds ?? []).filter((catalogId) => draft.catalogIds.includes(catalogId)),
  });
  return { ok: true, id, slug };
};

/** Publishing shows the list in Listas for everyone; unpublishing takes it back to a draft. */
export const setFilmiaListPublishedAsAdmin = async (
  user: AdminUser,
  id: string,
  published: boolean,
): Promise<FilmiaListAdminResult> => {
  if (!isAdmin(user)) return NOT_ADMIN;
  const list = await db.query.filmiaLists.findFirst({ where: eq(filmiaLists.id, id), with: { items: true } });
  if (!list) return { ok: false, problems: ["Esa lista ya no existe."] };
  if (published) {
    const problems = validateFilmiaListMeta(list);
    if (list.items.filter((item) => !item.pending).length === 0) problems.push("Agrega al menos un título antes de publicar.");
    const pendingProblem = pendingPublishProblem(list.items.filter((item) => item.pending).length);
    if (pendingProblem) problems.push(pendingProblem);
    if (problems.length) return { ok: false, problems };
  }
  await db
    .update(filmiaLists)
    .set({ publishedAt: published ? (list.publishedAt ?? new Date()) : null })
    .where(eq(filmiaLists.id, id));
  return { ok: true, id, slug: list.slug };
};

export type FilmiaListSearchHit = {
  catalogId: string;
  name: string;
  year: number | null;
  kind: "MOVIE" | "SERIES";
  posterPath: string | null;
};

/** Titles already in Filmia's catalog that match the words, for adding them by hand. */
export const searchFilmiaListTitlesAsAdmin = async (user: AdminUser, query: string): Promise<FilmiaListSearchHit[]> => {
  if (!isAdmin(user)) return [];
  const hits = await searchStoredCatalog(query.slice(0, 120), 12);
  return hits.map((hit) => ({
    catalogId: hit.id,
    name: hit.name,
    year: hit.year ?? null,
    kind: hit.kind,
    posterPath: hit.posterPath ?? null,
  }));
};
