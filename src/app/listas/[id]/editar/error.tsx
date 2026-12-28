"use client";

import { ListasErrorPanel } from "@/app/listas/ListasErrorPanel";

export default function EditListError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ListasErrorPanel title="No se pudo editar la lista" error={error} reset={reset} backHref="/listas" backLabel="Volver a Listas" />;
}
