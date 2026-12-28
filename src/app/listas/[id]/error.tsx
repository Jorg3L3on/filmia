"use client";

import { ListasErrorPanel } from "@/app/listas/ListasErrorPanel";

export default function ListaDetailError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ListasErrorPanel title="Esta lista no cargó" error={error} reset={reset} backHref="/listas" backLabel="Volver a Listas" />;
}
