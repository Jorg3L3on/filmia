"use client";

import { useState, useTransition } from "react";
import { setTitleRating } from "@/app/actions/titles";
import { Button } from "@/components/Button";
import { ReviewText } from "@/components/ficha/ReviewText";
import { StarScore } from "@/components/ficha/StarScore";
import { useDiaryRemoval } from "@/components/ficha/use-diary-removal";
import { MarkWatchedSheet } from "@/components/MarkWatchedSheet";
import { RatingStars } from "@/components/RatingStars";
import { ShareButton, ShareIcon } from "@/components/share/ShareButton";
import type { Platform } from "@/db/enums";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { formatWatchedDate, toDateInput } from "@/lib/dates";
import { PLATFORM_LABEL, slugify } from "@/lib/labels";
import { reviewShareText } from "@/lib/share-card";
import { reviewMax } from "@/lib/text-limits";
import { buttonClass, fieldClass } from "@/lib/ui";

type TuFuncionProps = {
  titleId: string;
  titleName: string;
  watchedAt: Date | string;
  undated?: boolean;
  rating: number | null;
  review: string | null;
  platform: Platform | null;
  posterPath?: string | null;
  sharePath: string;
  cardVersion: string;
};

/**
 * «Tu función» (FIL-I95-2): your date, platform, stars and review on top of a watched film's ficha,
 * and the only place there to edit, share or remove the entry (FIL-145).
 */
export const TuFuncion = ({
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
}: TuFuncionProps) => {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [draftRating, setDraftRating] = useState<number | null>(null);
  const [draftLine, setDraftLine] = useState(review ?? "");
  const [error, setError] = useState<string | null>(null);
  const { hidden, remove } = useDiaryRemoval({ titleId, watchedAt, undated, posterPath });
  const line = review?.trim() ?? "";
  const date = new Date(watchedAt);

  const saveQuick = () => {
    if (draftRating == null || pending) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("rating", String(draftRating));
      // The review travels only when it changed: rating never touches one already saved.
      if (draftLine !== (review ?? "")) {
        formData.set("review", draftLine.trim());
      }
      const failed = await answerOr(
        async () => {
          await setTitleRating(titleId, formData);
          return null;
        },
        (message) => message,
      );
      setError(failed);
    });
  };

  if (hidden) {
    // The section's title hides with it (VistaSection).
    return <span data-vista-oculta hidden />;
  }

  return (
    <div className="ficha-panel space-y-4" data-ficha-tu-funcion>
      <dl className="flex flex-wrap items-start gap-x-6 gap-y-3 text-[15px]">
        <div>
          <dt className="text-sm text-fog">Fecha</dt>
          <dd className="text-paper">{undated ? "Vista alguna vez" : formatWatchedDate(date)}</dd>
        </div>
        {platform ? (
          <div>
            <dt className="text-sm text-fog">Dónde la viste</dt>
            <dd className="text-paper">{PLATFORM_LABEL[platform]}</dd>
          </div>
        ) : null}
        {rating != null ? (
          <div>
            <dt className="text-sm text-fog">Tu calificación</dt>
            <dd className="text-paper">
              <StarScore rating={rating} />
            </dd>
          </div>
        ) : null}
      </dl>

      {rating != null ? (
        line ? <ReviewText text={line} /> : null
      ) : (
        <div className="space-y-3">
          <RatingStars value={draftRating} onChange={setDraftRating} showValue={false} />
          <textarea
            value={draftLine}
            maxLength={reviewMax(review)}
            rows={2}
            onChange={(event) => setDraftLine(event.target.value)}
            placeholder="Tu reseña (opcional)"
            aria-label="Tu reseña"
            className={cn(fieldClass, "max-h-60 resize-none [field-sizing:content]")}
          />
          {error ? (
            <p role="alert" className="vidrio-aviso">
              {error}
            </p>
          ) : null}
          <Button type="button" size="lg" className="w-full" onClick={saveQuick} disabled={draftRating == null || pending}>
            {pending ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          {undated ? "Agregar al diario" : "Editar"}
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
    </div>
  );
};
