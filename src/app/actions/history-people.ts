"use server";

import {
  isHistoryPersonRole,
  removeOpenedPeopleFor,
  restoreOpenedPeopleFor,
} from "@/lib/history/people";
import { cleanName, cleanPath, validId } from "@/lib/history/person-input";
import type { RecentPerson } from "@/lib/history/types";
import { requireUserId } from "@/lib/session";

const RESTORE_MAX = 100;

/** ✕ (ids) or «Borrar» (no ids). Answers what it removed. */
export const removeOpenedPeople = async ({ ids }: { ids?: number[] } = {}): Promise<RecentPerson[]> => {
  const userId = await requireUserId();
  const cleanIds = ids === undefined ? undefined : ids.filter(validId).slice(0, RESTORE_MAX);
  return removeOpenedPeopleFor(userId, { ids: cleanIds });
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
