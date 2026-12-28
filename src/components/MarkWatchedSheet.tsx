"use client";

import { useId, useState, useTransition } from "react";
import { isSessionExpiredError } from "@/lib/session-expired-copy";
import { actionErrorMessage } from "@/lib/use-optimistic-action";
import { markTitleWatched } from "@/app/actions/watchlist";
import { Button } from "@/components/Button";
import { PlatformChips } from "@/components/PlatformChips";
import { RatingStars } from "@/components/RatingStars";
import { Sheet, SheetHandle, useOpenGeneration } from "@/components/Sheet";
import type { Platform } from "@/db/enums";
import { cn } from "@/lib/cn";
import {
  dateInputForPreset,
  formatWatchedDate,
  isoDateToUtcNoon,
  todayDateInput,
  yesterdayDateInput,
  type WatchedDatePreset,
} from "@/lib/dates";
import { FUTURE_DATE_ERROR } from "@/lib/diary-date";
import { PLATFORM_LABEL } from "@/lib/labels";
import { WATCHLIST_SAVE_LABEL } from "@/lib/mark-seen";
import type { QueuePlace } from "@/lib/queue-place";
import { reviewMax } from "@/lib/text-limits";
import { showToast } from "@/lib/toast";
import { TOAST_COPY, toastPoster } from "@/lib/toast-alerts";
import { eyebrowClass, fieldClass, focusRing } from "@/lib/ui";

/** «Hoy», «Ayer» or «3 de marzo de 2026», never the machine's date. */
const dayLabel = (isoDate: string) => {
  if (!isoDate) {
    return "Sin fecha";
  }
  return isoDate === todayDateInput()
    ? "Hoy"
    : isoDate === yesterdayDateInput()
      ? "Ayer"
      : formatWatchedDate(isoDateToUtcNoon(isoDate));
};

/** What the folded «Más detalles» row holds: «Hoy · Netflix · reseña». */
const detailsSummary = (
  watchedAt: string,
  platform: Platform | "",
  note: string,
) => {
  const parts = [
    dayLabel(watchedAt),
    platform ? PLATFORM_LABEL[platform] : null,
    note.trim() ? "reseña" : null,
  ].filter(Boolean);
  return parts.join(" · ");
};

const ChevronIcon = ({ open }: { open: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={cn("transition-transform duration-[var(--duration-hover)]", open && "rotate-180")}
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);

const DATE_PRESETS: { id: WatchedDatePreset; label: string }[] = [
  { id: "today", label: "Hoy" },
  { id: "yesterday", label: "Ayer" },
  { id: "custom", label: "Elegir fecha" },
];

type MarkWatchedSheetProps = {
  open: boolean;
  titleId: string;
  titleName: string;
  /** Prefill date (YYYY-MM-DD) when editing an existing diario entry. */
  initialWatchedAt?: string | null;
  rating?: number | null;
  review?: string | null;
  /**
   * Saved «Dónde la vi». `undefined` = the caller doesn't know it (deck, sala,
   * Quiero ver): the field is only sent when the user taps a chip, so a saved
   * platform is never wiped by a caller that couldn't prefill it.
   */
  platform?: Platform | null;
  saveLabel?: string;
  /** Skip the generic «Marcada como vista» toast (the caller shows its own). */
  silent?: boolean;
  posterPath?: string | null;
  /**
   * No longer used: the sheet now stays open until the save lands and shows its error inside
   * (UX-10). Kept so the mazo's callers compile unchanged.
   */
  toastOnError?: boolean;
  onClose: () => void;
  /** Called with the YYYY-MM-DD the user just confirmed, once the write has landed (UX-10). */
  onSaved?: (watchedAt: string, rating: number | null, saved: { review: string | null; place: QueuePlace | null }) => void;
  onError?: (message: string) => void;
  /**
   * Replaces `markTitleWatched(titleId, …)`: the ficha preview (FIL-I8) has no
   * Title yet and creates it watched with the same form. Throw to report.
   */
  submit?: (formData: FormData) => Promise<QueuePlace | null | void>;
};

export const MarkWatchedSheet = ({
  open,
  titleId,
  titleName,
  initialWatchedAt = null,
  rating = null,
  review = "",
  platform,
  saveLabel = WATCHLIST_SAVE_LABEL,
  silent = false,
  posterPath = null,
  onClose,
  onSaved,
  onError,
  submit,
}: MarkWatchedSheetProps) => {
  const generation = useOpenGeneration(open);

  return (
    <MarkWatchedSheetFields
      key={`${generation}:${titleId}:${initialWatchedAt}:${rating}:${review}:${platform ?? "?"}`}
      open={open}
      titleId={titleId}
      titleName={titleName}
      initialWatchedAt={initialWatchedAt}
      rating={rating}
      review={review}
      platform={platform}
      saveLabel={saveLabel}
      silent={silent}
      posterPath={posterPath}
      onClose={onClose}
      onSaved={onSaved}
      onError={onError}
      submit={submit}
    />
  );
};

const MarkWatchedSheetFields = ({
  open,
  titleId,
  titleName,
  initialWatchedAt = null,
  rating = null,
  review = "",
  platform,
  saveLabel = WATCHLIST_SAVE_LABEL,
  silent = false,
  posterPath = null,
  onClose,
  onSaved,
  onError,
  submit,
}: MarkWatchedSheetProps) => {
  const poster = toastPoster(posterPath);
  const titleDomId = useId();
  const hasInitialDate = Boolean(initialWatchedAt);
  const [datePreset, setDatePreset] = useState<WatchedDatePreset>(
    hasInitialDate ? "custom" : "today",
  );
  const [watchedAt, setWatchedAt] = useState(
    initialWatchedAt || todayDateInput(),
  );
  const [value, setValue] = useState<number | null>(rating);
  const [note, setNote] = useState(review ?? "");
  const noteMax = reviewMax(review);
  const [selectedPlatform, setSelectedPlatform] = useState<Platform | "">(platform ?? "");
  const [platformDirty, setPlatformDirty] = useState(false);
  // Stars and Guardar first (FIL-I21-8); Fecha, Dónde la vi and Reseña fold under «Más detalles»,
  // open from the start when there is already a note or the date is not today.
  const [detailsOpen, setDetailsOpen] = useState(
    Boolean((review ?? "").trim()) || (hasInitialDate && initialWatchedAt !== todayDateInput()),
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handlePreset = (preset: WatchedDatePreset) => {
    setDatePreset(preset);
    setError(null);
    if (preset !== "custom") {
      setWatchedAt(dateInputForPreset(preset));
    }
  };

  const handleCustomDate = (next: string) => {
    setDatePreset("custom");
    setWatchedAt(next);
    setError(null);
  };

  // The sheet stays open and the button locked until the server answers (UX-10): a second tap
  // never lands on the ficha behind it, and nothing says «vista» before it is saved.
  const handleSave = () => {
    if (isPending) {
      return;
    }
    if (!watchedAt) {
      setError("Elige una fecha.");
      return;
    }
    // The iPhone's wheel lets you stop past `max`; the server checks it too.
    if (watchedAt > todayDateInput()) {
      setDetailsOpen(true);
      setError(FUTURE_DATE_ERROR);
      return;
    }

    setError(null);
    startTransition(async () => {
      let place: QueuePlace | null = null;
      try {
        const formData = new FormData();
        formData.set("watchedAt", watchedAt);
        if (value != null) {
          formData.set("rating", String(value));
        }
        // Untouched, it is not sent: a caller that did not know there was a review never wipes it.
        if (note !== (review ?? "")) {
          formData.set("review", note.trim());
        }
        if (platform !== undefined || platformDirty) {
          // "" = Ninguna → null server-side (parsePlatform).
          formData.set("platform", selectedPlatform);
        }
        place = (await (submit ? submit(formData) : markTitleWatched(titleId, formData))) ?? null;
      } catch (caught) {
        const message = actionErrorMessage(caught, "No se pudo guardar.");
        onError?.(message);
        // The sheet is still open: the error shows inside it.
        setError(isSessionExpiredError(caught) ? null : message);
        return;
      }
      onSaved?.(watchedAt, value, { review: note.trim() || null, place });
      onClose();
      if (!silent) {
        showToast({
          title: hasInitialDate ? TOAST_COPY.diaryUpdated : TOAST_COPY.markedSeen,
          description: titleName,
          poster,
        });
      }
    });
  };

  const closeUnlessSaving = () => {
    if (!isPending) {
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={closeUnlessSaving}
      labelledBy={titleDomId}
      overlayLabel="Cerrar Marqué visto"
      layer="top"
      dragDismiss
      portal
    >
      <div className="flex flex-col items-center px-5 pt-3">
        <SheetHandle className="sm:hidden" />
        <div className="flex w-full items-start gap-3">
          <h2
            id={titleDomId}
            className="min-w-0 line-clamp-2 text-balance pt-1 font-serif text-[1.75rem] leading-[1.1] tracking-tight text-paper"
          >
            <span className="sr-only">Marqué visto: </span>
            {titleName}
          </h2>
        </div>
      </div>

      <div
        className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5"
        data-no-sheet-drag
      >
        <div className="space-y-2">
          <p className={cn(eyebrowClass, "text-center")}>
            Tu calificación
          </p>
          <RatingStars value={value} onChange={setValue} />
        </div>

        {initialWatchedAt ? (
          <p className="text-pretty text-center text-sm text-fog">
            Ya está en tu diario: {dayLabel(initialWatchedAt).toLowerCase()}. Si eliges otro día, al guardar cambia esa
            fecha; no se añade otra.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="vidrio-aviso">
            {error}
          </p>
        ) : null}

        <button
          type="button"
          aria-expanded={detailsOpen}
          aria-controls={`${titleDomId}-details`}
          onClick={() => setDetailsOpen((current) => !current)}
          className={cn(
            "flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-1 py-2 text-left text-sm font-medium text-fog hover:text-paper",
            focusRing,
          )}
        >
          <span>Más detalles</span>
          <span className="flex items-center gap-2 text-right text-sm font-normal text-mist">
            {!detailsOpen ? detailsSummary(watchedAt, selectedPlatform, note) : null}
            <ChevronIcon open={detailsOpen} />
          </span>
        </button>

        {detailsOpen ? (
          <div id={`${titleDomId}-details`} className="space-y-5">
            <fieldset className="min-w-0 space-y-2">
              <legend className={eyebrowClass}>
                Fecha
              </legend>
              <div
                role="radiogroup"
                aria-label="Fecha en que la viste"
                className="grid grid-cols-3 gap-1.5"
              >
                {DATE_PRESETS.map((preset) => {
                  const selected = datePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handlePreset(preset.id)}
                      className={cn(
                        "vidrio press-scale min-h-11 px-2 text-center text-sm font-medium",
                        focusRing,
                        selected && "vidrio-elegido",
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              {datePreset === "custom" ? (
                <label className="block min-w-0 space-y-1">
                  <span className="sr-only">Elegir fecha</span>
                  <input
                    type="date"
                    value={watchedAt}
                    max={todayDateInput()}
                    onChange={(event) => handleCustomDate(event.target.value)}
                    required
                    aria-label="Fecha en que la viste"
                    className={cn(fieldClass, "date-field")}
                  />
                </label>
              ) : null}
            </fieldset>

            <PlatformChips
              value={selectedPlatform}
              onChange={(next) => {
                setSelectedPlatform(next);
                setPlatformDirty(true);
              }}
              hint="Solo para tu registro. Dónde verla hoy se actualiza sola."
            />

            <label className="block space-y-2">
              <span className={eyebrowClass}>
                Reseña
              </span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value.slice(0, noteMax))}
                maxLength={noteMax}
                rows={3}
                placeholder="Una línea, un spoiler, un veredicto…"
                className={cn(fieldClass, "resize-none")}
              />
              <span className="block text-right text-sm text-mist" aria-live="polite">
                {note.length}/{noteMax}
              </span>
            </label>
          </div>
        ) : null}
      </div>

      {/* Pinned under the fields (UX-10): «Más detalles» opens above it, Guardar stays in view. */}
      <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-white/10 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row">
        <Button
          type="button"
          variant="secondary"
          onClick={closeUnlessSaving}
          disabled={isPending}
          className="w-full py-3 sm:w-auto sm:px-5"
        >
          Cancelar
        </Button>
        <Button
          type="button"
          onClick={handleSave}
          pending={isPending}
          pendingLabel="Guardando…"
          aria-busy={isPending || undefined}
          className="w-full flex-1 py-3"
        >
          {saveLabel}
        </Button>
      </div>
    </Sheet>
  );
};

