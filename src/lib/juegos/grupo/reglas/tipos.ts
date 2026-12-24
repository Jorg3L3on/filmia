/**
 * Mayor o menor en grupo, versión 2 (FIL-IDEA63): the shape of what the new rules keep in a partida.
 * Everything is optional on a saved partida, so one from the previous version still opens; each
 * rule lives in its own file next to this one (one function per rule, so they never step on each other).
 */

/** Wildcards, one of each per person per night. */
export type GrupoComodin = "cambio" | "reto";

export type GrupoComodines = { cambio: boolean; reto: boolean };

/** A bounce (FIL-IDEA63 step 3): the pot goes to whoever follows, who has one answer and a clock. */
export type GrupoRebote = { playerId: string; bote: number; segundos: number } | null;

/** A duel (step 4): two people answer in secret for 3 points. */
export type GrupoRetoEnCurso = { retadorId: string; rivalId: string; respuestas: Record<string, "lower" | "higher" | null> } | null;

/** The closing round (step 5), worth double, from last place to first. */
export type GrupoFinal = { activa: boolean; orden: string[]; indice: number };

export type GrupoPremio = { id: string; playerId: string; titulo: string };

/** What the version 2 rules keep on a partida. */
export type GrupoReglas = {
  /** Popcorn in the pot, shown filling up. */
  bote: number;
  /** Step of the ladder: the next hit is worth +1, +2, +3… */
  escalon: number;
  rebote: GrupoRebote;
  /** Per player id. */
  comodines: Record<string, GrupoComodines>;
  reto: GrupoRetoEnCurso;
  /** The current film is golden (worth double). */
  dorada: boolean;
  /** The last reveal was a photo finish (under 5 %): +2 extra. */
  fotoFinish: boolean;
  final: GrupoFinal | null;
  premios: GrupoPremio[];
};
