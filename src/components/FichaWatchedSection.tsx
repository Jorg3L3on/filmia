"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { ReviewText } from "@/components/ficha/ReviewText";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { useDiaryRemoval } from "@/components/ficha/use-diary-removal";
import { VistoMark } from "@/components/ficha/VistoMark";
import { MarkWatchedSheet } from "@/components/MarkWatchedSheet";
import { ShareButton, ShareIcon } from "@/components/share/ShareButton";
import type { Platform } from "@/db/enums";
import { formatWatchedDate, toDateInput } from "@/lib/dates";
import { slugify } from "@/lib/labels";
import { reviewShareText } from "@/lib/share-card";
import { buttonClass } from "@/lib/ui";

/**
 * «Mi registro»: your diary entry on the ficha of a watched series. A watched film has it in
 * «Tu función» instead (FIL-145), never both.
 */
type FichaWatchedSectionProps = {
  titleId: string;
  titleName: string;
  watchedAt: Date | string;
  /** FIL-I50: answered in a game, «vista alguna vez» — no diary day to show. */
  undated?: boolean;
  rating: number | null;
  review: string | null;
  platform: Platform | null;
  posterPath?: string | null;
  /** Public review page (FIL-I15-5), signed on the server. */
  sharePath: string;
  cardVersion: string;
};

export const FichaWatchedSection = ({
  titleId,
  titleName,
  watchedAt,
  undated = false,
  rating,
  review,
  platform,
  posterPath = null,
  sharePath,
  cardVersion,
}: FichaWatchedSectionProps) => {
  const [open, setOpen] = useState(false);
  const { hidden, remove } = useDiaryRemoval({ titleId, watchedAt, undated, posterPath });

  if (hidden) {
    return null;
  }

  return (
    <section className="ficha-panel space-y-4">
      <header className="space-y-2">
        <h2 className={sectionTitleClass}>Mi registro</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-fog">
          <VistoMark />
          {undated ? "Sin fecha" : formatWatchedDate(typeof watchedAt === "string" ? new Date(watchedAt) : watchedAt)}
        </p>
      </header>

      {review?.trim() ? <ReviewText text={review.trim()} /> : null}

      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          {undated ? "Agregar al diario" : "Editar registro"}
        </Button>
        <ShareButton
          path={sharePath}
          cardVersion={cardVersion}
          title={titleName}
          text={reviewShareText(titleName, rating, review)}
          fileName={`${slugify(titleName) || "filmia"}.jpg`}
          className={buttonClass({ variant: "secondary", className: "gap-2" })}
        >
          <ShareIcon className="size-4" />
          Compartir
        </ShareButton>
        <Button type="button" variant="danger" onClick={remove}>
          {undated ? "Quitar de vistas" : "Quitar del diario"}
        </Button>
      </div>

      <MarkWatchedSheet
        open={open}
        titleId={titleId}
        titleName={titleName}
        initialWatchedAt={undated ? null : toDateInput(watchedAt)}
        rating={rating}
        review={review}
        platform={platform}
        posterPath={posterPath}
        saveLabel="Guardar en el diario"
        onClose={() => setOpen(false)}
        onSaved={() => setOpen(false)}
      />
    </section>
  );
};
