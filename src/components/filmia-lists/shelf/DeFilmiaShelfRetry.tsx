"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { buttonClass } from "@/lib/ui";

/** FIL-I82-2 · the «De Filmia» shelf could not load: say so and offer Reintentar, here only. */
export const DeFilmiaShelfRetry = () => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3 text-sm text-fog">
      <span>No pudimos cargar las listas de Filmia.</span>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
        className={buttonClass({ variant: "secondary", size: "sm" })}
      >
        {pending ? "Cargando…" : "Reintentar"}
      </button>
    </div>
  );
};
