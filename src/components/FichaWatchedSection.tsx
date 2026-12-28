"use client";

import { useState } from "react";
import { clearTitleWatched, restoreTitleWatched } from "@/app/actions/watchlist";
import { Button } from "@/components/Button";
import { MarkWatchedSheet } from "@/components/MarkWatchedSheet";
import { WatchedBadge } from "@/components/WatchedBadge";
import { ShareButton, ShareIcon } from "@/components/share/ShareButton";
import type { Platform } from "@/db/enums";
import { actionErrorMessage } from "@/lib/action-answer";
import { formatWatchedDate, toDateInput } from "@/lib/dates";
import { showDiaryRemovedToast } from "@/lib/diary-undo";
import { slugify } from "@/lib/labels";
import { reviewShareText } from "@/lib/share-card";
import { showActionError, TOAST_COPY, toastPoster, retryAfterRevert } from "@/lib/toast-alerts";
import { cn } from "@/lib/cn";
import { buttonClass, focusRing, wellClass } from "@/lib/ui";

const REVIEW_CLAMP_CHARS = 240;

/** The review saved with «Vi esto» (FIL-I41-17): four lines, «Más» opens the rest. */
const WatchedReview = ({ text }: { text: string }) => {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > REVIEW_CLAMP_CHARS || text.split("\n").length > 4;
  return (
    <figure className="space-y-1.5">
      <figcaption className="text-[11px] font-medium uppercase tracking-[0.18em] text-mist">Reseña</figcaption>
      <blockquote
        className={cn(
          "whitespace-pre-line text-pretty text-sm leading-relaxed text-paper/90",
          long && !expanded && "line-clamp-4",
        )}
      >
        {text}
      </blockquote>
      {long ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className={cn("text-sm font-medium text-accent hover:text-accent-hover", focusRing)}
        >
          {expanded ? "Menos" : "Más"}
        </button>
      ) : null}
    </figure>
  );
};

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
  const [hidden, setHidden] = useState(false);
  const poster = toastPoster(posterPath);

  const handleRemove = () => {
    const isoDate = toDateInput(watchedAt);
    setHidden(true);
    const clear = clearTitleWatched(titleId);
    showDiaryRemovedToast({
      clear,
      restore: () => restoreTitleWatched(titleId, isoDate, undated),
      onUndo: () => setHidden(false),
      onUndoFailed: () => setHidden(true),
      poster,
    });
    void clear.catch((caught) => {
      setHidden(false);
      const message = actionErrorMessage(caught, "No se pudo quitar.");
      showActionError({
        title: TOAST_COPY.couldNotRemove,
        description: message,
        poster,
        retry: async () => {
          await retryAfterRevert(
            () => setHidden(true),
            () => setHidden(false),
            () => clearTitleWatched(titleId),
          );
          showDiaryRemovedToast({
            clear: Promise.resolve(),
            restore: () => restoreTitleWatched(titleId, isoDate, undated),
            onUndo: () => setHidden(false),
            onUndoFailed: () => setHidden(true),
            poster,
          });
        },
      });
    });
  };

  if (hidden) {
    return null;
  }

  return (
    <section className={`${wellClass} space-y-4 p-5`}>
      <header className="space-y-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-success">
          Mi registro
        </p>
        <h2 className="font-serif text-xl text-paper">{titleName}</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-fog">
          <WatchedBadge />
          {undated
            ? "Vista"
            : `Vista el ${formatWatchedDate(typeof watchedAt === "string" ? new Date(watchedAt) : watchedAt)}`}
        </p>
      </header>

      {review?.trim() ? <WatchedReview text={review.trim()} /> : null}

      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={() => setOpen(true)}>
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
        <Button type="button" variant="danger" onClick={handleRemove}>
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
