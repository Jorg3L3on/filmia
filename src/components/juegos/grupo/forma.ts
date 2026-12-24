"use client";

import { useSyncExternalStore } from "react";

/** The three boards of the group table: a TV or laptop, a phone held up and a phone on its side. */
export type Forma = "tele" | "tel" | "acostado";

const PORTRAIT = "(orientation: portrait)";
const SHORT = "(max-height: 500px)";
const WIDE = "(min-width: 960px)";

const subscribe = (onChange: () => void) => {
  const media = [PORTRAIT, SHORT, WIDE].map((query) => window.matchMedia(query));
  for (const each of media) each.addEventListener("change", onChange);
  return () => {
    for (const each of media) each.removeEventListener("change", onChange);
  };
};

const read = (): Forma => (window.matchMedia(PORTRAIT).matches ? "tel" : window.matchMedia(SHORT).matches ? "acostado" : "tele");

export const useForma = () => useSyncExternalStore(subscribe, read, (): Forma => "tele");

/** The setup has room for seats and rules side by side. */
export const useAncho = () => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);
