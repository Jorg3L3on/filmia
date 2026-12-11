"use client";

import { useState, type ReactNode } from "react";
import { startMayorFree } from "@/app/actions/juegos";
import { LensPill, LensSheet, MayorGame, MayorTopBar } from "@/components/juegos/MayorGame";
import { Segmented } from "@/components/juegos/grupo/GrupoParts";
import { MAYOR_LENSES, MAYOR_TIMER_DEFAULT, MAYOR_TIMER_OPTIONS, type MayorLensId, type MayorTimer } from "@/lib/juegos/mayor/core";
import type { MayorView } from "@/lib/juegos/mayor/store";
import { showActionError } from "@/lib/toast-alerts";
import { buttonClass } from "@/lib/ui";

const TIMER_CHOICES = MAYOR_TIMER_OPTIONS.map((seconds) => ({ value: String(seconds), label: seconds === 0 ? "Sin tiempo" : `${seconds} s` }));

/**
 * The free streak (FIL-I73-4): before it starts the person chooses the time per pair (10 s by default,
 * or «Sin tiempo»); an unfinished partida is picked up where it stopped, with its clock. After a streak,
 * «Otra vez» keeps the time and «Cambiar el tiempo» comes back here.
 */
export const MayorFree = ({
  lens,
  initialView,
  endExtra,
  lensRecords,
}: {
  lens: MayorLensId;
  /** The unfinished partida, or null to choose the time first. */
  initialView: MayorView | null;
  endExtra?: ReactNode;
  lensRecords: Partial<Record<MayorLensId, number>>;
}) => {
  const [view, setView] = useState(initialView);
  const [seconds, setSeconds] = useState<MayorTimer>(
    initialView?.timer && (MAYOR_TIMER_OPTIONS as readonly number[]).includes(initialView.timer.seconds)
      ? (initialView.timer.seconds as MayorTimer)
      : MAYOR_TIMER_DEFAULT,
  );
  const [starting, setStarting] = useState(false);
  const [lensOpen, setLensOpen] = useState(false);

  if (view) {
    return <MayorGame key={view.partidaId} initialView={view} endExtra={endExtra} lensRecords={lensRecords} onChangeTime={() => setView(null)} />;
  }

  const start = async () => {
    setStarting(true);
    try {
      const outcome = await startMayorFree(lens, seconds);
      if (!outcome.ok) {
        showActionError({ title: "No se pudo empezar", description: outcome.error });
        return;
      }
      setView(outcome.view);
    } catch {
      showActionError({ title: "Sin conexión", description: "Revisa tu conexión y vuelve a intentarlo." });
    } finally {
      setStarting(false);
    }
  };

  const best = lensRecords[lens] ?? 0;
  return (
    <div className="flex flex-1 flex-col" data-mayor="tiempo">
      <MayorTopBar eyebrow="Racha libre" title="Mayor o menor" chip={<LensPill label={MAYOR_LENSES[lens].short} onOpen={() => setLensOpen(true)} open={lensOpen} />} />
      <div className="juego-rise mt-8 flex flex-col gap-4">
        <section aria-labelledby="mayor-tiempo" className="flex flex-col gap-2">
          <h2 id="mayor-tiempo" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
            Tiempo por jugada
          </h2>
          <Segmented
            label="Tiempo por jugada"
            value={String(seconds)}
            options={TIMER_CHOICES}
            onChange={(value) => setSeconds(Number(value) as MayorTimer)}
          />
          <p className="px-1 text-sm leading-snug text-fog" aria-live="polite" data-mayor="tiempo-linea">
            {seconds === 0
              ? "Sin reloj: juega a tu ritmo hasta el primer fallo."
              : `Tienes ${seconds} segundos en cada par. Si se acaba el tiempo, la racha termina como un fallo.`}
          </p>
        </section>
        <p className="px-1 text-sm text-fog">{best > 0 ? `Tu récord con ${MAYOR_LENSES[lens].short} es ${best}.` : `Aún no tienes récord con ${MAYOR_LENSES[lens].short}.`}</p>
        <button
          type="button"
          onClick={start}
          disabled={starting}
          className={buttonClass({ variant: "primary", size: "lg", className: "mt-1 w-full" })}
          data-mayor="empezar"
        >
          Empezar
        </button>
      </div>
      <LensSheet open={lensOpen} onClose={() => setLensOpen(false)} current={lens} records={lensRecords} />
    </div>
  );
};
