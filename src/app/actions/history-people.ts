"use server";

import { getTmdbPersonGender } from "@/lib/tmdb";
import {
  historyRoleLabel,
  isHistoryPersonRole,
  recordOpenedPersonFor,
  removeOpenedPeopleFor,
  restoreOpenedPeopleFor,
} from "@/lib/history/people";
import type { HistoryPersonRole, RecentPerson } from "@/lib/history/types";
import { requireUserId } from "@/lib/session";

const NAME_MAX = 200;
const RESTORE_MAX = 100;

const validId = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;
const cleanName = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, NAME_MAX) : "");
const cleanPath = (value: unknown) => (typeof value === "string" && /^\/[\w.-]+$/.test(value) ? value : null);

/**
 * «Personas que viste» (FIL-I81-3): notes that the signed-in person opened someone's page, with the
 * role it was opened as. The cast's label (Actor / Actriz) comes from TMDB's gender; history never
 * breaks the person page, so any failure is swallowed.
 */
export const recordOpenedPerson = async (person: {
  tmdbPersonId: number;
  name: string;
  profilePath: string | null;
  role: HistoryPersonRole;
  roleLabel: string | null;
}): Promise<void> => {
  const name = cleanName(person?.name);
  if (!validId(person?.tmdbPersonId) || !name || !isHistoryPersonRole(person.role)) {
    return;
  }
  try {
    const userId = await requireUserId();
    const gender = person.role === "reparto" ? await getTmdbPersonGender(person.tmdbPersonId).catch(() => null) : null;
    await recordOpenedPersonFor(userId, {
      tmdbPersonId: person.tmdbPersonId,
      name,
      profilePath: cleanPath(person.profilePath),
      role: person.role,
      roleLabel: cleanName(person.roleLabel) || historyRoleLabel(person.role, gender),
    });
  } catch {
    // History is a nicety: the page stays as it is.
  }
};

/** ✕ (ids) or «Borrar» (no ids; `directorsOnly` under the Director chip). Answers what it removed. */
export const removeOpenedPeople = async ({ ids, directorsOnly = false }: { ids?: number[]; directorsOnly?: boolean } = {}): Promise<RecentPerson[]> => {
  const userId = await requireUserId();
  const cleanIds = ids === undefined ? undefined : ids.filter(validId).slice(0, RESTORE_MAX);
  return removeOpenedPeopleFor(userId, { ids: cleanIds, role: directorsOnly ? "director" : undefined });
};

/** «Deshacer» after ✕ or «Borrar». */
export const restoreOpenedPeople = async (people: RecentPerson[]): Promise<void> => {
  const userId = await requireUserId();
  const clean = (Array.isArray(people) ? people : [])
    .slice(0, RESTORE_MAX)
    .flatMap((person) => {
      const name = cleanName(person?.name);
      const openedAt = new Date(person?.openedAt);
      if (!validId(person?.tmdbPersonId) || !name || !isHistoryPersonRole(person.role) || Number.isNaN(openedAt.getTime())) {
        return [];
      }
      return [{ ...person, name, profilePath: cleanPath(person.profilePath), roleLabel: cleanName(person.roleLabel) || null, openedAt: openedAt.toISOString() }];
    });
  await restoreOpenedPeopleFor(userId, clean);
};
