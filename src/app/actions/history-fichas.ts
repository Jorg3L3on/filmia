"use server";

import type { TitleKind } from "@/db/enums";

/**
 * «Abriste hace poco» (FIL-I81): records that the signed-in person opened a ficha, in their
 * library or not. Skeleton: the name only; a later step of the initiative writes `OpenedFicha`.
 */
export const recordOpenedFicha = async (ficha: {
  kind: TitleKind;
  tmdbId: number;
  name: string;
  posterPath: string | null;
  year: number | null;
}): Promise<void> => {
  void ficha;
};
