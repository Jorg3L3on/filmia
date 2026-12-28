import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PaginaFila, PaginaRuta } from "@/components/para-ti/filas/Paginas";
import { filaAbierta } from "@/lib/filas/store";
import { filaHref } from "@/lib/filas/rutas";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Para ti" };

/** One row, opened: everything it has, or the route to a premiere. A row that is gone goes back to Para ti. */
export default async function FilaPage({ params }: { params: Promise<{ clave: string }> }) {
  const userId = await requireUserId();
  const { clave } = await params;
  let key = clave;
  try {
    key = decodeURIComponent(clave);
  } catch {
    // Written by hand: it will not match any row.
  }
  const fila = await filaAbierta(userId, key);
  if (!fila || fila.familia === "pregunta") redirect("/para-ti");
  if (fila.cara || fila.pedido || fila.lista) redirect(filaHref(fila));
  return fila.familia === "ruta" ? <PaginaRuta fila={fila} /> : <PaginaFila fila={fila} />;
}
