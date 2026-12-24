"use client";

import { useEffect } from "react";

/**
 * Keeps this device's screen on while `activo` (FIL-108). The shared screen of a room only shows:
 * with the buttons on the organizer's phone nobody touches it, and a tablet would dim and lock on
 * its own timer in the middle of a game.
 *
 * The browser drops the lock whenever the page is hidden (another app, the screen off by hand), so
 * it is asked for again each time the page comes back. Where the browser has no such lock, or says
 * no (battery saver), nothing happens: the screen follows the device's timer, as before.
 */
export const useDespierta = (activo: boolean) => {
  useEffect(() => {
    if (!activo || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let vivo = true;
    let candado: WakeLockSentinel | null = null;

    const pide = async () => {
      if (!vivo || document.visibilityState !== "visible" || (candado && !candado.released)) return;
      try {
        const nuevo = await navigator.wakeLock.request("screen");
        if (vivo) candado = nuevo;
        else void nuevo.release().catch(() => undefined);
      } catch {
        // Refused: nothing to do, and nothing to tell the people playing.
      }
    };

    void pide();
    document.addEventListener("visibilitychange", pide);
    return () => {
      vivo = false;
      document.removeEventListener("visibilitychange", pide);
      void candado?.release().catch(() => undefined);
    };
  }, [activo]);
};
