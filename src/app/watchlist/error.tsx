"use client";

import { useEffect } from "react";
import { Button } from "@/components/Button";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

/** Read error (FIL-I34-5, FIL-150): the glass panel of every section. It never blames the person. */
export default function WatchlistError({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md items-center py-10">
      <div role="alert" className="vidrio-panel w-full space-y-4 px-6 py-9 text-center">
        <h1 className="font-serif text-3xl text-paper">No pudimos cargar tu lista</h1>
        <p className="text-[15px] leading-relaxed text-fog">
          Tus títulos están a salvo. Reintenta o vuelve a Inicio; si sigue fallando, el problema es nuestro, no tuyo.
        </p>
        <div className="flex flex-col gap-3 pt-2">
          <Button type="button" size="lg" className="w-full" onClick={reset}>
            Reintentar
          </Button>
          <Button href="/" size="lg" variant="secondary" className="w-full">
            Volver a Inicio
          </Button>
        </div>
      </div>
    </div>
  );
}
