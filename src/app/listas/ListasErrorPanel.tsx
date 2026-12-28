"use client";

import { useEffect } from "react";
import { Button } from "@/components/Button";

/** What a page of Listas shows when it could not load: the same panel as the rest of the app. */
export const ListasErrorPanel = ({
  title,
  error,
  reset,
  backHref,
  backLabel,
}: {
  title: string;
  error: Error & { digest?: string };
  reset: () => void;
  backHref: string;
  backLabel: string;
}) => {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md items-center px-4 py-10">
      <div className="vidrio-panel w-full space-y-4 px-6 py-9 text-center">
        <h1 className="font-serif text-3xl text-paper">{title}</h1>
        <p className="text-[15px] leading-relaxed text-fog">
          Reintenta o vuelve atrás; si sigue fallando, el problema es nuestro, no tuyo.
        </p>
        <div className="flex flex-col gap-3 pt-2">
          <Button type="button" size="lg" className="w-full" onClick={reset}>
            Reintentar
          </Button>
          <Button href={backHref} size="lg" variant="secondary" className="w-full">
            {backLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};
