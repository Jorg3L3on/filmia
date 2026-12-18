"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** «Hoy» could not load: only this block says so, and the button asks the page again. */
export const HoyReintentar = () => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-3xl border border-line bg-surface/60 p-4" data-inicio="hoy-error">
      <p className="text-sm text-fog">No pudimos cargar lo de hoy.</p>
      <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className={cn("btn-vidrio press-scale inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold text-paper disabled:opacity-60", focusRing)}>
        {pending ? "Cargando…" : "Reintentar"}
      </button>
    </div>
  );
};
