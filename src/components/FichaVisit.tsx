"use client";

import { useEffect } from "react";
import { recordOpenedFicha } from "@/app/actions/history-fichas";
import { useNavLabel } from "@/components/NavOriginTracker";
import type { RecentFicha } from "@/lib/history/types";
import { browserFichaStorage, emitFichaOpened, fichaHref, rememberOpenedFicha } from "@/lib/ficha-session";

type FichaVisitProps = {
  /** Null on a ficha preview: nothing to remember until the Title exists. */
  titleId: string | null;
  /** Back label for the pages opened from this ficha («‹ Obsesión»). */
  name: string;
  /**
   * A preview (a title outside the library): the ficha as it shows, so «Abriste hace poco»
   * (FIL-I81-2) notes it too. An own ficha is noted by its `titleId`.
   */
  preview?: Omit<RecentFicha, "openedAt">;
};

export const FichaVisit = ({ titleId, name, preview }: FichaVisitProps) => {
  useNavLabel(name);
  const previewKind = preview?.kind;
  const previewTmdbId = preview?.tmdbId;
  useEffect(() => {
    if (!titleId) {
      return;
    }
    rememberOpenedFicha(titleId, browserFichaStorage());
    emitFichaOpened(fichaHref(titleId));
  }, [titleId]);

  // «Abriste hace poco»: noted in the account in the background, never waited on (once per ficha).
  useEffect(() => {
    if (titleId) {
      void recordOpenedFicha({ titleId });
    } else if (preview) {
      void recordOpenedFicha(preview);
    }
    // The preview object is rebuilt on every render; its key is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titleId, previewKind, previewTmdbId]);

  return null;
};
