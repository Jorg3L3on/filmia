"use client";

import { useState, useTransition } from "react";
import { descartarDuelo } from "@/app/extras/duelos/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** Beside a duel left half played: throw it away, after asking. */
export const DescartarDuelo = ({ retoId, nombre }: { retoId: string; nombre: string }) => {
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, empieza] = useTransition();
  const descarta = () => {
    setError(null);
    empieza(async () => {
      const outcome = await answerOr<Awaited<ReturnType<typeof descartarDuelo>>>(
        () => descartarDuelo(retoId),
        (message) => ({ ok: false, error: message }),
      );
      if (outcome.ok) setAbierto(false);
      else setError(outcome.error);
    });
  };
  return (
    <>
      <button
        type="button"
        className={cn("ex-vidrio ex-disco", focusRing)}
        aria-label={`Descartar el duelo con ${nombre}`}
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        data-retos="descartar"
      >
        <svg viewBox="0 0 24 24" width={20} height={20} className="ex-ic" aria-hidden="true">
          <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
        </svg>
      </button>
      <ConfirmDialog
        open={abierto}
        onClose={() => setAbierto(false)}
        title="¿Descartar este duelo?"
        description={`No se lo has mandado a ${nombre}: se borra lo que contestaste y nadie más se entera.`}
        confirmLabel="Descartar"
        pendingLabel="Descartando…"
        onConfirm={descarta}
        pending={pending}
        error={error}
      />
    </>
  );
};
