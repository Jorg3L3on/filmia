import type { GrupoFinal, GrupoReglas } from "@/lib/juegos/grupo/reglas/tipos";

export const MULTIPLICADOR_FINAL = 2;

/** The closing round, from last place to first (step 5). Skeleton: it never starts. */
export const iniciarFinal = (reglas: GrupoReglas, _puntos: Record<string, number>): GrupoReglas => reglas;

/** How far each person is from the leader, for the closing round (step 5). */
export const cuantoFalta = (_final: GrupoFinal, _puntos: Record<string, number>): Record<string, number> => ({});
