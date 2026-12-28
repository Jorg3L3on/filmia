"use client";

import { useEffect, useState } from "react";

const VISIT_KEY = "cineVisita";
/** In memory on purpose: Back finds the visit again, a reload starts a new one. */
const visits = new Map<string, Map<string, unknown>>();
let count = 0;

const currentVisit = () => {
  const id = (window.history.state as Record<string, unknown> | null)?.[VISIT_KEY];
  return typeof id === "string" ? id : null;
};

/**
 * What a block of Cine showed when this page of the history opened (FIL-151). Saving a film changes
 * the data; the block keeps what it had, also when you come back with Back, so nothing moves.
 */
export const useVisita = <T,>(block: string, arrived: T): T => {
  const [value] = useState<T>(() => {
    const id = typeof window === "undefined" ? null : currentVisit();
    const saved = id ? visits.get(id) : undefined;
    return saved?.has(block) ? (saved.get(block) as T) : arrived;
  });
  // Every render: changing the year replaces the history entry, and the mark goes with it.
  useEffect(() => {
    let id = currentVisit();
    if (!id) {
      id = `v${Date.now()}-${(count += 1)}`;
      window.history.replaceState({ ...window.history.state, [VISIT_KEY]: id }, "");
    }
    const visit = visits.get(id) ?? new Map<string, unknown>();
    visit.set(block, value);
    visits.set(id, visit);
  });
  return value;
};
