"use client";

import { useSyncExternalStore, useTransition } from "react";
import { setFilmiaListFollow } from "./actions";
import { answerOr } from "@/lib/action-answer";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";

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
  const [pending, startTransition] = useTransition();

  const save = (next: boolean) =>
    startTransition(async () => {
      const result = await answerOr(() => setFilmiaListFollow(slug, next), (error) => ({ ok: false as const, error }));
      if (!result.ok) {
        // In the toast, not beside the button: there it pushed «⋯» off the phone.
        showActionError({ title: TOAST_COPY.couldNotSave, description: result.error, retry: () => save(next) });
        return;
      }
      set(slug, result.following);
    });
  const toggle = () => save(!following);

  return { following, pending, toggle };
};
