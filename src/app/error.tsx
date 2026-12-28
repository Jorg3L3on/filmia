"use client";

import { useEffect } from "react";
import { Button } from "@/components/Button";

type ErrorPageProps = {
  error: Error & { digest?: string };
  retry?: () => void;
  reset?: () => void;
};

const ErrorPage = ({ error, retry, reset }: ErrorPageProps) => {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const handleRetry = () => {
    if (retry) {
      retry();
      return;
    }
    reset?.();
  };

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md items-center px-4 py-10">
      <div className="vidrio-panel w-full space-y-4 px-6 py-9 text-center">
        <h1 className="font-serif text-3xl text-paper">Algo salió mal</h1>
        <p className="text-[15px] leading-relaxed text-fog">
          Esta escena no cargó. Reintenta o vuelve a Inicio; si sigue fallando, el problema es nuestro, no tuyo.
        </p>
        <div className="flex flex-col gap-3 pt-2">
          <Button type="button" size="lg" className="w-full" onClick={handleRetry}>
            Reintentar
          </Button>
          <Button href="/" size="lg" variant="secondary" className="w-full">
            Volver a Inicio
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ErrorPage;
