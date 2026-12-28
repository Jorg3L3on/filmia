"use client";

import { useEffect } from "react";
import { Button } from "@/components/Button";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function InicioError({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md items-center px-4 py-10">
      <div className="vidrio-panel w-full space-y-4 px-6 py-9 text-center">
        <h1 className="font-serif text-3xl text-paper">Inicio no cargó</h1>
        <p className="text-[15px] leading-relaxed text-fog">
          Reintenta en un momento; si sigue fallando, el problema es nuestro, no tuyo.
        </p>
        <div className="flex flex-col gap-3 pt-2">
          <Button type="button" size="lg" className="w-full" onClick={reset}>
            Reintentar
          </Button>
          <Button href="/watchlist" size="lg" variant="secondary" className="w-full">
            Ir a Quiero ver
          </Button>
        </div>
      </div>
    </div>
  );
}
