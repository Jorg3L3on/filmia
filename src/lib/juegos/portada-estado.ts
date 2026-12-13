/** What the page computed for each game on the portada of Extras (FIL-I56-2, FIL-I76). */

export type TandaRowState = {
  /** «Nueva», «4 de 10», «Terminada». */
  chip: string;
  fresh: boolean;
  posters: string[];
  answered?: number;
  total?: number;
};

/** A game's state on the portada: its chip, and for a daily how today went. */
export type GameRowState = {
  chip: string;
  fresh: boolean;
  /** Dailies: «played» shows the result, «half» «A medias», «new» «Nueva». */
  daily?: {
    state: "played" | "half" | "new";
    /** Mayor o menor: one square per pair. */
    answers?: boolean[];
    score?: number;
    total: number;
    /** Accounts that finished today's. */
    players: number;
    /** The big card's eyebrow, e.g. «Hoy toca año». */
    eyebrow?: string;
  };
};
