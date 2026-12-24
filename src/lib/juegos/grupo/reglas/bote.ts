import type { GrupoReglas } from "@/lib/juegos/grupo/reglas/tipos";

/** Empty rules for a new partida: nothing is in the pot, no wildcard is spent. */
export const reglasIniciales = (playerIds: readonly string[]): GrupoReglas => ({
  bote: 0,
  escalon: 0,
  rebote: null,
  comodines: Object.fromEntries(playerIds.map((id) => [id, { cambio: true, reto: true }])),
  reto: null,
  dorada: false,
  fotoFinish: false,
  final: null,
  premios: [],
});

/** The pot after a hit (step 2). Skeleton: the pot does not change yet. */
export const llenarBote = (reglas: GrupoReglas, _valor: number): GrupoReglas => reglas;

/** Whoever stands (step 2): the pot becomes points. Skeleton: nothing happens yet. */
export const plantarse = (reglas: GrupoReglas): GrupoReglas => reglas;
