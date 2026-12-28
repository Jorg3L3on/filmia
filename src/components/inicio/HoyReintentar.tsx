"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/Button";

/** A block that could not load: only this block says so, and the button asks the page again. */
export const HoyReintentar = ({ mensaje = "No pudimos cargar lo de hoy." }: { mensaje?: string }) => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className="vidrio-aviso flex flex-col items-start gap-3" data-inicio="hoy-error">
      <p>{mensaje}</p>
      <Button variant="secondary" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
        {pending ? "Cargando…" : "Reintentar"}
      </Button>
    </div>
  );
};
