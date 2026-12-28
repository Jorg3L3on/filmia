"use client";

import { ListasErrorPanel } from "@/app/listas/ListasErrorPanel";

export default function ListasError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ListasErrorPanel title="Listas no cargó" error={error} reset={reset} backHref="/" backLabel="Volver a Inicio" />;
}
