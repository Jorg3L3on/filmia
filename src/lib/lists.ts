import { createId } from "@paralleldrive/cuid2";
import { and, eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { db, lists } from "@/db";
import { DEFAULT_LISTS, FIXED_LIST_SLUGS, isSeriesStatusListSlug, SERIES_STATUS_LISTS, type SeriesStatusListSlug } from "@/lib/list-slugs";

export * from "@/lib/list-slugs";

export const ensureDefaultLists = cache(async (userId: string) => {
  const existing = await db.query.lists.findMany({
    where: and(eq(lists.userId, userId), inArray(lists.slug, [...FIXED_LIST_SLUGS])),
    columns: { id: true, slug: true, name: true, kind: true },
  });
  const bySlug = new Map(existing.map((list) => [list.slug, list]));

  await Promise.all(
    DEFAULT_LISTS.map(async (list) => {
      const current = bySlug.get(list.slug);

      if (!current) {
        const now = new Date();
        await db.insert(lists).values({
          id: createId(),
          userId,
          slug: list.slug,
          name: list.name,
          description: list.description,
          kind: list.kind,
          createdAt: now,
          updatedAt: now,
        });
        return;
      }

      if (current.name !== list.name || current.kind !== list.kind) {
        await db.update(lists).set({ name: list.name, kind: list.kind }).where(eq(lists.id, current.id));
      }
    }),
  );

  return db.query.lists.findMany({
    where: and(eq(lists.userId, userId), inArray(lists.slug, [...FIXED_LIST_SLUGS])),
  });
});

/**
 * Devuelve el id de la lista por estado de serie del usuario, creándola si aún
 * no existe. El índice único (userId, slug) hace la creación segura ante
 * carreras: si otra petición la creó antes, se reutiliza esa.
 */
export const ensureSeriesStatusList = async (
  userId: string,
  slug: SeriesStatusListSlug,
) => {
  const definition = SERIES_STATUS_LISTS.find((list) => list.slug === slug);
  if (!definition) {
    throw new Error("Lista de estado desconocida.");
  }

  const now = new Date();
  await db
    .insert(lists)
    .values({
      id: createId(),
      userId,
      slug: definition.slug,
      name: definition.name,
      description: definition.description,
      kind: definition.kind,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  const list = await db.query.lists.findFirst({
    where: and(eq(lists.userId, userId), eq(lists.slug, slug)),
    columns: { id: true },
  });

  if (!list) {
    throw new Error("No se pudo preparar la lista de la serie.");
  }

  return list.id;
};

/** Where a title can be moved to: the lists a person fills by hand, never Quiero ver nor the one it is in. */
export const moveTargets = (
  assignable: readonly { id: string; name: string; slug: string | null; kind: string }[],
  fromListId?: string,
) =>
  assignable
    .filter((list) => list.id !== fromListId && list.kind !== "WATCHLIST" && !isSeriesStatusListSlug(list.slug))
    .map(({ id, name }) => ({ id, name }));
