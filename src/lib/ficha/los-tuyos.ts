import { and, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { db, listMembers, lists, titles, users } from "@/db";

/** Most people «Los tuyos» lists; a ficha is not a roster. */
const MAX_TUYOS = 12;

export type TuyoRow = { userId: string; name: string | null; rating: number | null };

/**
 * Quien comparte una lista contigo (dueño o miembro de una lista donde tú también estás) y también vio
 * esta película (FIL-I95-4). Solo salen su nombre y su calificación: nunca su reseña, y nadie con quien
 * no compartes una lista, aunque ambos compartan lista con una tercera persona.
 */
export const losTuyosOf = async (userId: string, catalogId: string): Promise<TuyoRow[]> => {
  const myLists = db
    .select({ id: lists.id })
    .from(lists)
    .where(eq(lists.userId, userId))
    .union(db.select({ id: listMembers.listId }).from(listMembers).where(eq(listMembers.userId, userId)));
  const [owners, members] = await Promise.all([
    db.select({ id: lists.userId }).from(lists).where(and(inArray(lists.id, myLists), ne(lists.userId, userId))),
    db
      .select({ id: listMembers.userId })
      .from(listMembers)
      .where(and(inArray(listMembers.listId, myLists), ne(listMembers.userId, userId))),
  ]);
  const people = [...new Set([...owners, ...members].map((row) => row.id))];
  if (people.length === 0) {
    return [];
  }

  const rows = await db
    .select({ userId: titles.userId, name: users.name, rating: titles.rating })
    .from(titles)
    .innerJoin(users, eq(users.id, titles.userId))
    .where(and(eq(titles.catalogId, catalogId), isNotNull(titles.watchedAt), inArray(titles.userId, people)));

  return rows
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (a.name ?? "").localeCompare(b.name ?? "", "es"))
    .slice(0, MAX_TUYOS);
};
