"use client";

import { useState, useTransition } from "react";
import { abrirSala } from "@/app/sala/actions";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/**
 * «Abrir sala»: a new room on this screen, the one everybody will look at. With `otra` the person
 * already has a room open: this is the quiet way to close it and start over. Glass, as the buttons
 * of Extras (`extras.css`, which the page that draws this brings).
 */
export const AbrirSala = ({ juego, otra = false }: { juego: string | null; otra?: boolean }) => {
  const [abriendo, empieza] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={abriendo}
        data-sala="abrir"
        className={cn("ex-boton w-full disabled:opacity-60", otra ? "ex-vidrio" : "ex-cristal", focusRing)}
        onClick={() =>
          empieza(async () => {
            const respuesta = await abrirSala(juego).catch(() => ({ ok: false as const, error: "No pudimos abrir la sala. Intenta de nuevo." }));
            // A room that opened never answers: the action takes this screen to it.
            if (respuesta && !respuesta.ok) setError(respuesta.error);
          })
        }
      >
        {abriendo ? "Abriendo…" : otra ? "Cerrarla y abrir otra" : "Abrir sala"}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
};
