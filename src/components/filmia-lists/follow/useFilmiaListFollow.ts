"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { setFilmiaListFollow } from "./actions";
import { answerOr } from "@/lib/action-answer";

/**
 * «Seguir» lives in two places on a Filmia list (the header, and the «⋯» menu once the header has
 * folded), so both read one value per list from this store and never disagree.
 */
const values = new Map<string, boolean>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const set = (slug: string, following: boolean) => {
  values.set(slug, following);
  for (const listener of listeners) listener();
};

export const useFilmiaListFollow = (slug: string, initial: boolean) => {
  const following = useSyncExternalStore(
    subscribe,
    () => values.get(slug) ?? initial,
    () => initial,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const next = !following;
    setError(null);
    startTransition(async () => {
      const result = await answerOr(() => setFilmiaListFollow(slug, next), (error) => ({ ok: false as const, error }));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      set(slug, result.following);
    });
  };

  return { following, pending, error, toggle };
};
