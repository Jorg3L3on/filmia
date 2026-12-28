import type { Cara, FilaVista } from "@/lib/filas/types";

/** Where each part of Para ti opens. */

export const antojoHref = (pedido?: string) => (pedido ? `/para-ti/antojo?h=${pedido}` : "/para-ti/antojo");
export const personaHref = (cara: Pick<Cara, "id" | "role">) => `/para-ti/persona/${cara.id}?rol=${cara.role === "director" ? "director" : "reparto"}`;

export const filaHref = (fila: Pick<FilaVista, "key" | "cara" | "pedido" | "lista">) =>
  fila.cara ? personaHref(fila.cara) : fila.pedido ? antojoHref(fila.pedido) : fila.lista ? `/listas/filmia/${fila.lista}` : `/para-ti/fila/${encodeURIComponent(fila.key)}`;
