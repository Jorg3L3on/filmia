"use client";

import { useId, useState } from "react";
import { Button } from "@/components/Button";
import { RatingStars } from "@/components/RatingStars";
import { Sheet, SheetHandle, useOpenGeneration } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import { reviewMax } from "@/lib/text-limits";
import { fieldClass } from "@/lib/ui";

type RatingSheetProps = {
  open: boolean;
  titleId: string;
  rating: number | null;
  review?: string | null;
  pending?: boolean;
  /** The last save failed: said here, over what the person wrote. */
  error?: string | null;
  onClose: () => void;
  onSave?: (next: { rating: number | null; review: string }) => void;
};

export const RatingSheet = ({
  open,
  titleId,
  rating,
  review = "",
  pending = false,
  error = null,
  onClose,
  onSave,
}: RatingSheetProps) => {
  const generation = useOpenGeneration(open);

  return (
    <RatingSheetFields
      // Not by value: the ficha shows the new stars while they save, and the draft must outlive that.
      key={`${generation}:${titleId}`}
      open={open}
      rating={rating}
      review={review}
      pending={pending}
      error={error}
      onClose={onClose}
      onSave={onSave}
    />
  );
};

const RatingSheetFields = ({
  open,
  rating,
  review = "",
  pending,
  error,
  onClose,
  onSave,
}: Omit<RatingSheetProps, "titleId">) => {
  const titleDomId = useId();
  const [value, setValue] = useState<number | null>(rating);
  const [note, setNote] = useState(review ?? "");
  const noteMax = reviewMax(review);

  const handleSave = () => {
    onSave?.({ rating: value, review: note.trim() });
    if (!onSave) {
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      labelledBy={titleDomId}
      overlayLabel="Cerrar tu nota"
      layer="top"
      dragDismiss
    >
      <div className="flex flex-col items-center px-5 pt-3">
        <SheetHandle />
        <h2 id={titleDomId} className="font-serif text-3xl text-paper">
          Tu calificación
        </h2>
      </div>

      <div className="space-y-5 px-5 py-6" data-no-sheet-drag>
        <RatingStars value={value} onChange={setValue} />

        <label className="block space-y-2">
          <span className="sr-only">Reseña corta opcional</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, noteMax))}
            maxLength={noteMax}
            rows={3}
            placeholder="Escribe una nota corta (opcional)"
            className={cn(fieldClass, "resize-none bg-canvas")}
          />
          <span className="block text-right text-[11px] text-mist" aria-live="polite">
            {note.length}/{noteMax}
          </span>
        </label>

        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}

        <Button
          type="button"
          onClick={handleSave}
          pending={pending}
          pendingLabel="Guardando…"
          className="w-full py-3"
        >
          Guardar
        </Button>
      </div>
    </Sheet>
  );
};
