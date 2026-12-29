"use client";

import { useState } from "react";
import { deshacerVista, responderVista, type RespuestaVista } from "@/app/actions/filas";
import { Pulgar } from "@/components/para-ti/filas/piezas";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { FilaTitulo } from "@/lib/filas/types";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";

const DICHO: Record<RespuestaVista, string> = { liked: "Más como esta", meh: "Menos como esta", no: "Va a tus filas" };

/** «¿Ya la viste?» between two rows: one cover, one tap. */
export const Pregunta = ({ clave, title }: { clave: string; title: FilaTitulo }) => {
  const [answer, setAnswer] = useState<RespuestaVista | null>(null);
  const [saved, setSaved] = useState<{ titleId: string | null; created: boolean } | null>(null);

  const responder = async (next: RespuestaVista) => {
    setAnswer(next);
    const result = await responderVista(title.key, next).catch(() => null);
    if (result?.ok) {
      setSaved({ titleId: result.titleId, created: result.created });
      return;
    }
    setAnswer(null);
    showActionError({ title: TOAST_COPY.couldNotSave, description: result?.error ?? TOAST_COPY.connectionLostDetail });
  };

  const deshacer = async () => {
    if (!saved || !answer) return;
    const before = { answer, saved };
    setAnswer(null);
    setSaved(null);
    const result = await deshacerVista(title.key, saved.titleId, saved.created).catch(() => null);
    if (result?.ok) return;
    setAnswer(before.answer);
    setSaved(before.saved);
    showActionError({ title: TOAST_COPY.couldNotUndo, description: TOAST_COPY.retryHint });
  };

  return (
    <section className="fl-fila fl-pregunta" aria-label={`¿Ya viste ${title.name}?`} data-nav-anchor={`fila:${clave}`} data-fila={clave} data-familia="pregunta">
      {answer ? (
        <div className="cine-vidrio fl-respondida" role="status">
          <span className="fl-semilla">
            <PosterImage name="" posterPath={title.posterPath} ratio="fill" sizes="30px" tmdbSize="w185" />
          </span>
          <p className="min-w-0 flex-1 text-left">{DICHO[answer]}</p>
          <button type="button" className={cn("fl-deshacer", focusRing)} disabled={!saved} onClick={() => void deshacer()}>
            Deshacer
          </button>
        </div>
      ) : (
        <div className="fl-pregunta-caja">
          <span className="fl-pregunta-poster">
            <PosterImage name={title.name} posterPath={title.posterPath} ratio="fill" sizes="132px" />
          </span>
          <div>
            <h2 className="fl-pregunta-titulo">¿Ya la viste?</h2>
            <div className="mt-4 flex gap-2.5">
              <button type="button" className={cn("cine-disco fl-disco-m press-scale", focusRing)} aria-label={`Me gustó ${title.name}`} onClick={() => void responder("liked")}>
                <Pulgar />
              </button>
              <button type="button" className={cn("cine-disco fl-disco-m press-scale", focusRing)} aria-label={`No tanto: ${title.name}`} onClick={() => void responder("meh")}>
                <Pulgar abajo />
              </button>
            </div>
            <button type="button" className={cn("fl-no-vista", focusRing)} onClick={() => void responder("no")}>
              No la he visto
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
