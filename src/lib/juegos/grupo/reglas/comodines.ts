import type { GrupoComodin, GrupoReglas } from "@/lib/juegos/grupo/reglas/tipos";

export const puedeUsar = (reglas: GrupoReglas, playerId: string, comodin: GrupoComodin): boolean => reglas.comodines[playerId]?.[comodin] ?? false;

/** Spend a wildcard (step 4). Skeleton: nothing is spent yet. */
export const usarComodin = (reglas: GrupoReglas, _playerId: string, _comodin: GrupoComodin): GrupoReglas => reglas;

/** The Reto: two people answer in secret for 3 points (step 4). Skeleton: no duel yet. */
export const PUNTOS_RETO = 3;
export const resolverReto = (reglas: GrupoReglas): GrupoReglas => reglas;
