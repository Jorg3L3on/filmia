"use client";

import { useState, type FormEvent } from "react";
import { setSeriesSeason, setSeriesStatus } from "@/app/actions/titles";
import { Button } from "@/components/Button";
import type { SeriesStatus } from "@/db/enums";
import { cn } from "@/lib/cn";
import {
  SERIES_STATUS_LABEL,
  SERIES_STATUSES,
  formatSeriesSeason,
} from "@/lib/labels";
import { SERIES_STATUS_LISTS } from "@/lib/list-slugs";
import { seriesStatusListSlug } from "@/lib/series-status-lists";
import { showToast } from "@/lib/toast";
import { TOAST_COPY, toastPoster } from "@/lib/toast-alerts";
import { useStickyOptimistic } from "@/lib/use-optimistic-action";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { eyebrowClass, fieldClass, focusRing } from "@/lib/ui";

type SeriesStatusPanelProps = {
  titleId: string;
  seriesStatus: SeriesStatus | null;
  seriesSeason: number | null;
  posterPath?: string | null;
};

type SeriesState = {
  status: SeriesStatus | null;
  season: number | null;
};

/** Lista automática a la que entra la serie con ese estado (Terminada: ninguna). */
const statusListName = (status: SeriesStatus | null) => {
  const slug = seriesStatusListSlug(status);
  return SERIES_STATUS_LISTS.find((list) => list.slug === slug)?.name;
};

const sameSeriesState = (left: SeriesState, right: SeriesState) =>
  left.status === right.status && left.season === right.season;

export const SeriesStatusPanel = ({
  titleId,
  seriesStatus,
  seriesSeason,
  posterPath = null,
}: SeriesStatusPanelProps) => {
  const poster = toastPoster(posterPath);
  const { value, error, isSaving, run } = useStickyOptimistic(
    { status: seriesStatus, season: seriesSeason },
    sameSeriesState,
    `serie:${titleId}`,
  );
  const [seasonDraft, setSeasonDraft] = useState(
    seriesSeason != null ? String(seriesSeason) : "",
  );
  const [seasonError, setSeasonError] = useState<string | null>(null);

  /** The number went blank with the status: when that save fails, it comes back too. */
  const clearing = async (save: Promise<unknown>, draft: string) => {
    try {
      await save;
    } catch (caught) {
      setSeasonDraft(draft);
      throw caught;
    }
  };

  const handleStatus = (status: SeriesStatus) => {
    const nextStatus = value.status === status ? null : status;
    const listName = statusListName(nextStatus);
    const draft = seasonDraft;
    if (nextStatus == null) {
      setSeasonDraft("");
    }
    run(
      {
        status: nextStatus,
        season: nextStatus == null ? null : value.season,
      },
      async () => {
        await clearing(setSeriesStatus(titleId, nextStatus == null ? "NONE" : nextStatus), draft);
        showToast({
          title: nextStatus ? TOAST_COPY.seriesStatusUpdated : TOAST_COPY.seriesStatusCleared,
          description: listName ? `También en ${listName}` : undefined,
          poster,
        });
      },
      "status",
    );
  };

  const handleClear = () => {
    const draft = seasonDraft;
    setSeasonDraft("");
    const save = async () => {
      await clearing(setSeriesStatus(titleId, "NONE"), draft);
      showToast({ title: TOAST_COPY.seriesStatusCleared, poster });
    };
    run({ status: null, season: null }, save, "status");
  };

  const handleSeason = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setSeasonError(null);

    const raw = String(formData.get("seriesSeason") ?? "").trim();
    const season = raw === "" ? null : Number(raw);
    if (season != null && (!Number.isInteger(season) || season < 1 || season > 100)) {
      setSeasonError("La temporada debe ser un entero entre 1 y 100.");
      return;
    }

    const save = async () => {
      await setSeriesSeason(titleId, formData);
      showToast({
        title: season == null ? "Temporada quitada" : "Temporada guardada",
        description: formatSeriesSeason(season) ?? undefined,
        poster,
      });
    };
    run({ ...value, season }, save, "season");
  };

  return (
    <section className="ficha-panel space-y-4" aria-label="Estado de la serie">
      <header className="space-y-1">
        <p className={eyebrowClass}>Serie</p>
        <h2 className={sectionTitleClass}>
          {value.status ? SERIES_STATUS_LABEL[value.status] : "¿En qué vas?"}
        </h2>
        <p className="text-sm text-fog">
          Di si la estás viendo, si la terminaste o si la dejaste.{value.season != null ? ` Vas en la temporada ${value.season}.` : ""}
        </p>
      </header>

      <div
        role="group"
        aria-label="Estado de la serie"
        className="flex flex-wrap gap-2"
      >
        {SERIES_STATUSES.map((status) => {
          const isCurrent = value.status === status;

          return (
            <button
              key={status}
              type="button"
              onClick={() => handleStatus(status)}
              disabled={isSaving("status")}
              aria-pressed={isCurrent}
              aria-label={
                isCurrent
                  ? `Quitar estado ${SERIES_STATUS_LABEL[status]}`
                  : `Marcar como ${SERIES_STATUS_LABEL[status]}`
              }
              className={cn(
                "vidrio vidrio-toque press-scale min-h-9 px-3.5 text-sm font-medium",
                focusRing,
                isCurrent && "vidrio-elegido",
              )}
            >
              {SERIES_STATUS_LABEL[status]}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSeason} className="flex flex-wrap items-end gap-3">
        <label className="block max-w-[9rem] space-y-1.5">
          <span className="block text-sm text-fog">Temporada actual</span>
          <input
            type="number"
            name="seriesSeason"
            min={1}
            max={100}
            value={seasonDraft}
            onChange={(event) => setSeasonDraft(event.target.value)}
            placeholder="—"
            aria-label="Temporada actual"
            className={fieldClass}
          />
        </label>
        <Button
          type="submit"
          pending={isSaving("season")}
          pendingLabel="Guardando…"
        >
          Guardar temporada
        </Button>
      </form>

      {value.status ? (
        <Button
          type="button"
          variant="secondary"
          onClick={handleClear}
          disabled={isSaving("status")}
          aria-label="Quitar estado de la serie"
        >
          Quitar estado
        </Button>
      ) : null}

      {error || seasonError ? (
        <p role="alert" className="vidrio-aviso">
          {error ?? seasonError}
        </p>
      ) : null}
    </section>
  );
};
