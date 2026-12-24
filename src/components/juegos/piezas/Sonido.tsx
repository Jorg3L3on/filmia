"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { Ic } from "@/components/juegos/piezas/Ic";
import { calla, suena, type SuenaArgs } from "@/lib/juegos/sonidos";

/** The sound of the games one plays alone: on until the person mutes it, remembered in this browser. */

const KEY = "filmia:juegos:sonido";
const EVENT = "filmia:juegos:sonido";

const read = () => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};

const subscribe = (onChange: () => void) => {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
};

const useSonido = () => useSyncExternalStore(subscribe, read, () => true);

/** Plays a sound unless muted; whatever still rings stops when the game leaves the screen. */
export const useSuena = () => {
  const on = useSonido();
  useEffect(() => () => calla(), []);
  return useCallback(
    (...args: SuenaArgs) => {
      if (on) suena(...args);
    },
    [on],
  );
};

export const BotonSonido = () => {
  const on = useSonido();
  const toggle = () => {
    try {
      localStorage.setItem(KEY, on ? "0" : "1");
    } catch {
      // Without storage the choice cannot be kept.
    }
    window.dispatchEvent(new Event(EVENT));
    if (on) calla();
    else suena("toque");
  };
  return (
    <button type="button" className="jg-cabeza-boton jg-press" aria-pressed={!on} aria-label="Silenciar el juego" onClick={toggle}>
      <Ic name={on ? "suena" : "mudo"} size={22} />
    </button>
  );
};
