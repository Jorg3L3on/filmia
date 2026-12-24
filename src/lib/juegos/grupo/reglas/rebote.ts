import type { GrupoReglas } from "@/lib/juegos/grupo/reglas/tipos";

/** A miss with a pot: it bounces to whoever follows (step 3). Skeleton: no bounce yet. */
export const rebotar = (reglas: GrupoReglas, _siguienteId: string): GrupoReglas => reglas;

/** The bounced answer: right takes the pot, wrong burns it (step 3). Skeleton: nothing happens yet. */
export const resolverRebote = (reglas: GrupoReglas, _acierto: boolean): GrupoReglas => reglas;
