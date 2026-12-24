"use client";

import { useOptimistic, useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { pillActionClass } from "@/lib/ui";
import type { SigueFilm } from "@/app/actions/ficha-sigue";

/**
 * «Quiero ver» (a film that is out) or «Avísame» (one that is not): the same
 * Quiero ver add, in place, undone by a second tap. A failed save goes back.
 */
export default function LoQueSigueButton({
  film,
  initial,
  notOut,
  action,
}: {
  film: SigueFilm;
  initial: boolean;
  notOut: boolean;
  action: (film: SigueFilm, on: boolean) => Promise<{ ok: boolean; inWatchlist: boolean }>;
}) {
  const [saved, setSaved] = useState(initial);
  const [shown, setShown] = useOptimistic(saved);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const on = !shown;
    setFailed(false);
    startTransition(async () => {
      setShown(on);
      const result = await action(film, on).catch(() => ({ ok: false, inWatchlist: !on }));
      setSaved(result.inWatchlist);
      setFailed(!result.ok);
    });
  };

  const off = notOut ? "Avísame" : "Quiero ver";
  const on = notOut ? "Te avisamos" : "En Quiero ver";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={shown}
        aria-busy={pending || undefined}
        data-lo-que-sigue-button={shown ? "on" : "off"}
        className={cn(shown ? pillActionClass.neutral : pillActionClass.primary)}
      >
        {shown ? on : off}
      </button>
      <span role="status" className="text-xs text-fog">
        {failed ? "No se pudo guardar. Intenta de nuevo." : ""}
      </span>
    </div>
  );
}
