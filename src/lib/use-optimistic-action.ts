"use client";

import { useEffect, useEffectEvent, useState } from "react";
import {
  initialSaves,
  saveSettled,
  saveStarted,
  sendSave,
  serverSent,
  shownValue,
  unfinishedSaves,
  type Save,
} from "@/lib/optimistic-saves";
import { isSessionExpiredError, NEXT_UNEXPECTED_RESPONSE } from "@/lib/session-expired-copy";

export {
  sameIdList,
  sameOrderedIds,
  swapAdjacentIds,
} from "@/lib/optimistic-ids";

export const actionErrorMessage = (
  error: unknown,
  fallback = "No se pudo guardar.",
) =>
  error instanceof Error && error.message && error.message !== NEXT_UNEXPECTED_RESPONSE
    ? error.message
    : fallback;

/**
 * Optimistic value that stays put after the save is answered (until the
 * server prop actually changes). Plain `useOptimistic` snaps back to the
 * stale RSC props the moment the action resolves, which is the flicker
 * Jorge feels while Neon + revalidatePath catch up.
 *
 * Plain state on purpose, never `startTransition(async …)`: React holds every
 * page change until an async transition ends, so one slow save froze the dock (FIL-122).
 * Since the person can now leave first, `key` names the control: coming back before
 * the answer shows the pending choice, not the old value.
 */
export const useStickyOptimistic = <T,>(
  serverValue: T,
  isSame: (left: T, right: T) => boolean = Object.is,
  key?: string,
) => {
  const [left] = useState(() => unfinishedSaves<T>(key));
  const [saves, setSaves] = useState(() => initialSaves(serverValue, left));
  const [error, setError] = useState<string | null>(null);

  if (!isSame(serverValue, saves.serverSeen)) {
    setSaves(serverSent(saves, serverValue));
  }

  const settle = async (save: Save<T>, isGone: () => boolean = () => false) => {
    const outcome = await save.settled;
    if (isGone()) {
      return;
    }
    setSaves((current) => saveSettled(current, save, outcome.ok));
    if (!outcome.ok) {
      // «Sesión vencida» is already the one toast on screen (FIL-I41-18): no inline copy.
      setError(isSessionExpiredError(outcome.caught) ? null : actionErrorMessage(outcome.caught));
    }
  };

  // Saves this control sent before the person left and came back.
  const settleLeft = useEffectEvent((isGone: () => boolean) => {
    left.forEach((save) => void settle(save, isGone));
  });
  useEffect(() => {
    let gone = false;
    settleLeft(() => gone);
    return () => {
      gone = true;
    };
  }, []);

  /** `tag` names what is being saved, for `isSaving`. */
  const run = (next: T, action: () => Promise<unknown>, tag?: string) => {
    const save = sendSave(next, action, { key, tag });
    setError(null);
    setSaves((current) => saveStarted(current, save));
    void settle(save);
  };

  return {
    value: shownValue(saves),
    error,
    isPending: saves.inFlight.length > 0,
    isSaving: (tag: string) => saves.inFlight.some((save) => save.tag === tag),
    run,
    setError,
  };
};
