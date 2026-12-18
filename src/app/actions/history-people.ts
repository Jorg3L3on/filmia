"use server";

import type { HistoryPersonRole } from "@/lib/history/types";

/**
 * «Personas que viste» (FIL-I81): records that the signed-in person opened someone's page, with
 * the role it was opened as. Skeleton: the name only; a later step of the initiative writes
 * `OpenedPerson`.
 */
export const recordOpenedPerson = async (person: {
  tmdbPersonId: number;
  name: string;
  profilePath: string | null;
  role: HistoryPersonRole;
  roleLabel: string | null;
}): Promise<void> => {
  void person;
};
