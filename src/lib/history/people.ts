import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import { db, openedPeople } from "@/db";
import { HISTORY_ROW_SIZE, type HistoryPersonRole, type RecentPerson } from "@/lib/history/types";

/**
 * «Personas que viste» (FIL-I81-3): the last people whose page the person opened, with the role
 * they were opened as. One row per person in `OpenedPerson`: opening again moves it to the front.
 */

/** Rows kept per user; older ones are trimmed on write. */
export const PEOPLE_KEEP = 60;

export const HISTORY_PERSON_ROLES = ["director", "reparto", "fotografia", "guion"] as const satisfies readonly HistoryPersonRole[];

export const isHistoryPersonRole = (value: unknown): value is HistoryPersonRole =>
  HISTORY_PERSON_ROLES.includes(value as HistoryPersonRole);

/** TMDB gender codes: 1 woman, 2 man (0 unknown, 3 non-binary). */
const TMDB_WOMAN = 1;
const TMDB_MAN = 2;

/**
 * The word under the face: «Dirección», «Guion», «Fotografía», and for the cast «Actriz» or
 * «Actor» when TMDB knows, «Reparto» when it does not.
 */
export const historyRoleLabel = (role: HistoryPersonRole, gender: number | null = null): string => {
  switch (role) {
    case "director":
      return "Dirección";
    case "guion":
      return "Guion";
    case "fotografia":
      return "Fotografía";
    case "reparto":
      return gender === TMDB_WOMAN ? "Actriz" : gender === TMDB_MAN ? "Actor" : "Reparto";
  }
};

/** «Director» in Buscar's chips keeps only the people opened as directors. */
export const onlyDirectors = (people: readonly RecentPerson[]): RecentPerson[] =>
  people.filter((person) => person.role === "director");

type OpenedPersonRow = typeof openedPeople.$inferSelect;

export const toRecentPerson = (row: OpenedPersonRow): RecentPerson => {
  const role: HistoryPersonRole = isHistoryPersonRole(row.role) ? row.role : "reparto";
  return {
    tmdbPersonId: row.tmdbPersonId,
    name: row.name,
    profilePath: row.profilePath,
    role,
    roleLabel: row.roleLabel?.trim() || historyRoleLabel(role),
    openedAt: row.openedAt.toISOString(),
  };
};

export const getRecentPeople = async (userId: string): Promise<RecentPerson[]> => {
  const rows = await db
    .select()
    .from(openedPeople)
    .where(eq(openedPeople.userId, userId))
    .orderBy(desc(openedPeople.openedAt))
    .limit(HISTORY_ROW_SIZE);
  return rows.map(toRecentPerson);
};

export type OpenedPersonInput = {
  tmdbPersonId: number;
  name: string;
  profilePath: string | null;
  role: HistoryPersonRole;
  roleLabel: string | null;
};

/** Notes (or moves to the front) one opened person, then trims the user's history to PEOPLE_KEEP. */
export const recordOpenedPersonFor = async (userId: string, person: OpenedPersonInput, now: Date = new Date()) => {
  const values = {
    userId,
    tmdbPersonId: person.tmdbPersonId,
    name: person.name,
    profilePath: person.profilePath,
    role: person.role,
    roleLabel: person.roleLabel,
    openedAt: now,
  };
  await db
    .insert(openedPeople)
    .values(values)
    .onConflictDoUpdate({
      target: [openedPeople.userId, openedPeople.tmdbPersonId],
      set: { name: values.name, profilePath: values.profilePath, role: values.role, roleLabel: values.roleLabel, openedAt: now },
    });
  const keep = await db
    .select({ id: openedPeople.tmdbPersonId })
    .from(openedPeople)
    .where(eq(openedPeople.userId, userId))
    .orderBy(desc(openedPeople.openedAt))
    .limit(PEOPLE_KEEP);
  if (keep.length === PEOPLE_KEEP) {
    await db.delete(openedPeople).where(and(eq(openedPeople.userId, userId), notInArray(openedPeople.tmdbPersonId, keep.map((row) => row.id))));
  }
};

/**
 * ✕ on one face (ids) or «Borrar» on the row (no ids, or directors only under the Director chip).
 * Answers what it removed so «Deshacer» can put it back as it was.
 */
export const removeOpenedPeopleFor = async (
  userId: string,
  { ids, role }: { ids?: number[]; role?: HistoryPersonRole } = {},
): Promise<RecentPerson[]> => {
  if (ids && ids.length === 0) {
    return [];
  }
  const where = and(
    eq(openedPeople.userId, userId),
    ids ? inArray(openedPeople.tmdbPersonId, ids) : undefined,
    role ? eq(openedPeople.role, role) : undefined,
  );
  const removed = await db.delete(openedPeople).where(where).returning();
  return removed.map(toRecentPerson);
};

/** «Deshacer»: the removed people come back with their own time, so the order is the same. */
export const restoreOpenedPeopleFor = async (userId: string, people: readonly RecentPerson[]) => {
  if (people.length === 0) {
    return;
  }
  await db
    .insert(openedPeople)
    .values(
      people.map((person) => ({
        userId,
        tmdbPersonId: person.tmdbPersonId,
        name: person.name,
        profilePath: person.profilePath,
        role: person.role,
        roleLabel: person.roleLabel,
        openedAt: new Date(person.openedAt),
      })),
    )
    .onConflictDoNothing();
};
