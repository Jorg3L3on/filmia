"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { buttonClass } from "@/lib/ui";

/** «Hoy» could not load: only this block says so, and the button asks the page again. */
export const HoyReintentar = () => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-3xl border border-line bg-surface/60 p-4" data-inicio="hoy-error">
      <p className="text-sm text-fog">No pudimos cargar lo de hoy.</p>
      <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className={buttonClass({ variant: "glass", size: "md" })}>
        {pending ? "Cargando…" : "Reintentar"}
      </button>
    </div>
  );
};
