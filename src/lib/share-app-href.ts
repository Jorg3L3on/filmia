import { eq } from "drizzle-orm";
import { catalog, db, titles } from "@/db";
import { listAccessFor } from "@/lib/list-access";
import { auth } from "@/lib/session";
import { parseCompatShareId, verifyShareToken } from "@/lib/share-token";
import { previewFichaHref } from "@/lib/title-preview";

/**
 * Where «Abrir en Filmia» of a shared link goes for whoever is signed in; null without a session
 * (the page then stays as anyone sees it). A list only opens for its people: the rest go to Inicio,
 * and the answer never tells whether the list exists (FIL-144).
 */
const forViewer = async (href: (userId: string) => Promise<string | null>) => {
  const userId = (await auth())?.user?.id;
  return userId ? ((await href(userId)) ?? "/") : null;
};

const listHref = async (listId: string, userId: string) => ((await listAccessFor(listId, userId)) ? `/listas/${listId}` : null);

export const sharedListAppHref = (token: string) =>
  forViewer(async (userId) => {
    const listId = verifyShareToken("lista", token);
    return listId ? listHref(listId, userId) : null;
  });

export const sharedTopAppHref = (token: string) =>
  forViewer(async (userId) => {
    const listId = verifyShareToken("top", token);
    return listId ? listHref(listId, userId) : null;
  });

export const sharedCompatAppHref = (token: string) =>
  forViewer(async (userId) => {
    const id = verifyShareToken("compat", token);
    const parsed = id ? parseCompatShareId(id) : null;
    const href = parsed ? await listHref(parsed.listId, userId) : null;
    return href ? `${href}/juntos` : null;
  });

/** The film's own ficha, which anyone signed in can open: never the author's copy of it. */
export const sharedReviewAppHref = (token: string) =>
  forViewer(async () => {
    const id = verifyShareToken("resena", token);
    const [film] = id
      ? await db
          .select({ kind: catalog.kind, tmdbId: catalog.tmdbId })
          .from(titles)
          .innerJoin(catalog, eq(titles.catalogId, catalog.id))
          .where(eq(titles.id, id))
          .limit(1)
      : [];
    return film ? previewFichaHref(film.kind, film.tmdbId) : null;
  });
