"use client";

import { useOptimistic, useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { pillActionClass } from "@/lib/ui";
import type { SagaTeTocaSnapshot } from "./SagaTeToca";

/**
 * «Te toca»'s Quiero ver button (FIL-IDEA39, step 3): changes in place without
 * a reload, and a second tap takes the part back out. When the save fails it
 * returns to what it was and says so.
 */
export type SagaTeTocaButtonProps = {
  part: SagaTeTocaSnapshot;
  initial: boolean;
  action: (part: SagaTeTocaSnapshot, on: boolean) => Promise<{ ok: boolean; inWatchlist: boolean }>;
};

export default function SagaTeTocaButton({ part, initial, action }: SagaTeTocaButtonProps) {
  const [saved, setSaved] = useState(initial);
  const [shown, setShown] = useOptimistic(saved);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const on = !shown;
    setFailed(false);
    startTransition(async () => {
      setShown(on);
      const result = await action(part, on).catch(() => ({ ok: false, inWatchlist: !on }));
      setSaved(result.inWatchlist);
      setFailed(!result.ok);
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={shown}
        aria-busy={pending || undefined}
        data-saga-te-toca-watchlist={shown ? "on" : "off"}
        className={cn(shown ? pillActionClass.neutral : pillActionClass.primary)}
      >
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" fill={shown ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
          <path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1z" strokeLinejoin="round" />
        </svg>
        {shown ? "En Quiero ver" : "Quiero ver"}
      </button>
      <span role="status" className="text-xs text-fog">
        {failed ? "No se pudo guardar. Intenta de nuevo." : shown && !initial ? "Toca otra vez para quitarla." : ""}
      </span>
    </div>
  );
}
