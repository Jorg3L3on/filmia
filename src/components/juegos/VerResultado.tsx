"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { dismissErrorToasts } from "@/lib/toast";
import { showActionError } from "@/lib/toast-alerts";

/** Whether the server answers now. A refresh without a connection fails without a word. */
const hayRed = async () => {
  try {
    await fetch("/icon.png", { method: "HEAD", cache: "no-store" });
    return true;
  } catch {
    return false;
  }
};

/** Turns a finished game into its result, which the server draws. Without a connection it says so and can be tried again. */
export const useResultado = () => {
  const router = useRouter();
  const [abriendo, empieza] = useTransition();
  const [fallo, setFallo] = useState(false);
  const abre = useCallback(() => {
    empieza(async () => {
      setFallo(false);
      if (!(await hayRed())) {
        setFallo(true);
        showActionError({ title: "Sin conexión", description: "Tu partida quedó guardada. Vuelve a intentarlo." });
        return;
      }
      dismissErrorToasts();
      empieza(() => router.refresh());
    });
  }, [router]);
  return { abre, abriendo, fallo };
};

export const VerResultado = ({ autoFocus = false }: { autoFocus?: boolean }) => {
  const { abre, abriendo } = useResultado();
  return (
    <button type="button" onClick={abre} disabled={abriendo} className="jg-cristal jg-press" autoFocus={autoFocus} data-juego="ver-resultado">
      {abriendo ? "Abriendo…" : "Ver resultado"}
    </button>
  );
};

/** «Contando…» at the end of a game that opens its result by itself after `ms`; if that fails, the button. */
export const AbreResultado = ({ ms, children }: { ms: number; children: string }) => {
  const { abre, fallo } = useResultado();
  useEffect(() => {
    const timer = window.setTimeout(abre, ms);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the game ends
  }, []);
  return fallo ? (
    <button type="button" onClick={abre} className="jg-cristal jg-press" data-juego="ver-resultado">
      Ver resultado
    </button>
  ) : (
    <>{children}</>
  );
};
