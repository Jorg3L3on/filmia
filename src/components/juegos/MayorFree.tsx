"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { startMayorFree } from "@/app/actions/juegos";
import { LensPill, LensSheet } from "@/components/juegos/MayorLentes";
import { MayorGame } from "@/components/juegos/MayorGame";
import { Encabezado, Juego } from "@/components/juegos/piezas/Encabezado";
import { Opciones } from "@/components/juegos/piezas/Piezas";
import { useSuena } from "@/components/juegos/piezas/Sonido";
import { MAYOR_LENSES, MAYOR_TIMER_DEFAULT, MAYOR_TIMER_OPTIONS, type MayorLensId, type MayorTimer } from "@/lib/juegos/mayor/core";
import type { MayorView } from "@/lib/juegos/mayor/store";
import { dismissErrorToasts } from "@/lib/toast";
import { showActionError } from "@/lib/toast-alerts";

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
  const son = useSuena();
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
    son("turno", { k: 0 });
    try {
      const outcome = await startMayorFree(lens, seconds);
      if (!outcome.ok) {
        showActionError({ title: "No se pudo empezar", description: outcome.error });
        return;
      }
      dismissErrorToasts();
      setView(outcome.view);
    } catch {
      showActionError({ title: "Sin conexión", description: "Revisa tu conexión y vuelve a intentarlo." });
    } finally {
      setStarting(false);
    }
  };

  const best = lensRecords[lens] ?? 0;
  return (
    <Juego className="jg-libre" data-mayor="tiempo">
      <Encabezado titulo="Mayor o menor" derecha={<LensPill label={MAYOR_LENSES[lens].short} onOpen={() => setLensOpen(true)} open={lensOpen} />} sonido />
      <main className="jg-libre-cuerpo">
        <div className="jg-libre-marca jg-sube">
          <b className="jg-sf jg-num jg-neon" style={{ "--cifras": String(best).length } as CSSProperties}>
            {best}
          </b>
          <p>{best > 0 ? `Tu récord con ${MAYOR_LENSES[lens].short}` : `Aún no tienes récord con ${MAYOR_LENSES[lens].short}`}</p>
        </div>
        <section className="jg-libre-reglas" aria-labelledby="mayor-tiempo">
          <h2 className="jg-sf">{MAYOR_LENSES[lens].line} Sigue hasta el primer fallo.</h2>
          <p id="mayor-tiempo">Tiempo por jugada</p>
          <Opciones label="Tiempo por jugada" value={String(seconds)} options={TIMER_CHOICES} onChange={(value) => setSeconds(Number(value) as MayorTimer)} />
          <p className="jg-libre-linea" aria-live="polite" data-mayor="tiempo-linea">
            {seconds === 0 ? "Sin reloj: juega a tu ritmo." : "Si se acaba el tiempo, la racha termina."}
          </p>
          <button type="button" onClick={start} disabled={starting} className="jg-cristal jg-press" data-mayor="empezar">
            {starting ? "Empezando…" : "Empezar"}
          </button>
        </section>
      </main>
      <LensSheet open={lensOpen} onClose={() => setLensOpen(false)} current={lens} records={lensRecords} />
    </Juego>
  );
};
