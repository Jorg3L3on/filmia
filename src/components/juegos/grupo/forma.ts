"use client";

import { useSyncExternalStore } from "react";

/** The three boards of the group table: a TV or laptop, a phone held up and a phone on its side. */
export type Forma = "tele" | "tel" | "acostado";

const PORTRAIT = "(orientation: portrait)";
const SHORT = "(max-height: 500px)";
const WIDE = "(min-width: 960px)";

/** A screen the size of a phone, held up or on its side. */
const MANO = "(max-width: 699px), (max-height: 500px)";

const subscribe = (onChange: () => void) => {
  const media = [PORTRAIT, SHORT, WIDE, MANO].map((query) => window.matchMedia(query));
  for (const each of media) each.addEventListener("change", onChange);
  return () => {
    for (const each of media) each.removeEventListener("change", onChange);
  };
};

const read = (): Forma => (window.matchMedia(PORTRAIT).matches ? "tel" : window.matchMedia(SHORT).matches ? "acostado" : "tele");

export const useForma = () => useSyncExternalStore(subscribe, read, (): Forma => "tele");

/** The setup has room for seats and rules side by side. */
export const useAncho = () => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);

/** The shared screen of a room is drawn for a TV; opened on a phone it becomes a column that can be read. */
export const useMano = () => useSyncExternalStore(subscribe, () => window.matchMedia(MANO).matches, () => false);
