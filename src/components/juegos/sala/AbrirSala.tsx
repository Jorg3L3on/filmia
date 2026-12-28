"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { abrirSala, type SalaSinAbrir } from "@/app/sala/actions";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/**
 * «Abrir sala»: a new room on this screen, the one everybody will look at. With `abierta` the person
 * already has one: the way back to it comes first, and closing it to start over is the quiet
 * button. The server never closes a room this screen did not name (FIL-142). Glass, as the buttons
 * of Extras (`extras.css`, which the page that draws this brings).
 */
export const AbrirSala = ({ juego, abierta }: { juego: string | null; abierta: string | null }) => {
  const [abriendo, empieza] = useTransition();
  const [error, setError] = useState<string | null>(null);
  /** A room the server knew about and this page did not. */
  const [encontrada, setEncontrada] = useState<string | null>(null);
  const sala = encontrada ?? abierta;

  const abrir = () => {
    setError(null);
    empieza(async () => {
      const respuesta = await answerOr<SalaSinAbrir | undefined>(
        () => abrirSala(juego, sala),
        (mensaje) => ({ ok: false, error: mensaje }),
      );
      // A room that opened never answers: the action takes this screen to it.
      if (!respuesta) return;
      if (respuesta.abierta) setEncontrada(respuesta.abierta);
      else setError(respuesta.error);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {sala ? (
        <>
          {encontrada ? (
            <p role="status" className="text-base text-paper">
              Ya tienes una sala abierta. Si abres otra, esa se cierra para todos.
            </p>
          ) : null}
          <Link href={`/extras/sala/${sala}`} data-sala="volver" className={cn("ex-cristal ex-boton is-libre w-full", focusRing)}>
            Volver a tu sala {sala}
          </Link>
        </>
      ) : null}
      <button type="button" disabled={abriendo} data-sala="abrir" className={cn("ex-boton is-libre w-full", sala ? "ex-vidrio" : "ex-cristal", focusRing)} onClick={abrir}>
        {abriendo ? "Abriendo…" : sala ? "Cerrarla y abrir otra" : "Abrir sala"}
      </button>
      {error && !abriendo ? (
        <p role="alert" className="ex-aviso">
          {error}
        </p>
      ) : null}
    </div>
  );
};
