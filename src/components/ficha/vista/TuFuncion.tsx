"use client";

import { useState, useTransition } from "react";
import { markTitleWatched } from "@/app/actions/watchlist";
import { Button } from "@/components/Button";
import { MarkWatchedSheet } from "@/components/MarkWatchedSheet";
import { ShareButton, ShareIcon } from "@/components/share/ShareButton";
import type { Platform } from "@/db/enums";
import { cn } from "@/lib/cn";
import { formatWatchedDate, toDateInput } from "@/lib/dates";
import { PLATFORM_LABEL, slugify } from "@/lib/labels";
import { reviewShareText } from "@/lib/share-card";
import { reviewMax } from "@/lib/text-limits";
import { actionErrorMessage } from "@/lib/use-optimistic-action";
import { buttonClass, fieldClass, focusRing } from "@/lib/ui";

const RATINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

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

/** «Tu función» (FIL-I95-2): your date, platform, rating and line on top of a watched film's ficha. */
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
  const line = review?.trim() ?? "";
  const date = new Date(watchedAt);

  const saveQuick = () => {
    if (draftRating == null || pending) {
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("watchedAt", toDateInput(watchedAt));
        formData.set("rating", String(draftRating));
        if (draftLine !== (review ?? "")) {
          formData.set("review", draftLine.trim());
        }
        await markTitleWatched(titleId, formData);
      } catch (caught) {
        setError(actionErrorMessage(caught, "No se pudo guardar."));
      }
    });
  };

  return (
    <div className="space-y-4" data-ficha-tu-funcion>
      <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-2 text-sm">
        <div>
          <dt className="text-[11px] uppercase tracking-[0.18em] text-mist">Fecha</dt>
          <dd className="text-paper">{undated ? "Vista alguna vez" : formatWatchedDate(date)}</dd>
        </div>
        {platform ? (
          <div>
            <dt className="text-[11px] uppercase tracking-[0.18em] text-mist">Dónde la viste</dt>
            <dd className="text-paper">{PLATFORM_LABEL[platform]}</dd>
          </div>
        ) : null}
        {rating != null ? (
          <div>
            <dt className="text-[11px] uppercase tracking-[0.18em] text-mist">Tu calificación</dt>
            <dd className="font-serif text-2xl text-paper">
              {rating}
              <span className="text-sm text-fog">/10</span>
            </dd>
          </div>
        ) : null}
      </dl>

      {rating != null ? (
        line ? (
          <blockquote className="whitespace-pre-line text-pretty border-l-2 border-paper/20 pl-3 text-sm leading-relaxed text-paper/90">
            {line}
          </blockquote>
        ) : null
      ) : (
        <div className="space-y-3">
          <div role="radiogroup" aria-label="Tu calificación del 1 al 10" className="flex flex-wrap gap-1.5">
            {RATINGS.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={draftRating === value}
                onClick={() => setDraftRating(value)}
                className={cn(
                  "size-10 rounded-full border text-sm font-semibold motion-safe:transition-colors",
                  draftRating === value
                    ? "border-white bg-white text-[#14181d]"
                    : "border-paper/20 text-paper hover:border-paper/50",
                  focusRing,
                )}
              >
                {value}
              </button>
            ))}
          </div>
          <textarea
            value={draftLine}
            maxLength={reviewMax(review)}
            rows={2}
            onChange={(event) => setDraftLine(event.target.value)}
            placeholder="Tu línea sobre la película"
            aria-label="Tu línea"
            className={cn(fieldClass, "max-h-60 resize-none [field-sizing:content]")}
          />
          <Button type="button" onClick={saveQuick} disabled={draftRating == null || pending}>
            {pending ? "Guardando…" : "Guardar"}
          </Button>
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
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
