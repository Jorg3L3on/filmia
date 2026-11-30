import type { Step } from "@/lib/sesion/engine";

/**
 * FIL-I65-5 · old `?antojo=` links (notifications, shared links, Hoy's «Más como esto») land on La
 * lectura with that mood applied as the first answers, split at the middle of the person's
 * candidates (z 0). Unknown values open a clean session.
 */
const ANTOJO_STEPS: Record<string, Step[]> = {
  reir: [{ kind: "answer", dial: "risa", split: 0, side: "high" }],
  llorar: [{ kind: "answer", dial: "drama", split: 0, side: "high" }],
  miedo: [{ kind: "answer", dial: "miedo", split: 0, side: "high" }],
  adrenalina: [
    { kind: "answer", dial: "ritmo", split: 0, side: "high" },
    { kind: "answer", dial: "tension", split: 0, side: "high" },
  ],
  pensar: [{ kind: "answer", dial: "pensar", split: 0, side: "high" }],
  reciente: [{ kind: "answer", dial: "year", split: 0, side: "high" }],
  corta: [{ kind: "limit", maxRuntime: 100 }],
  joya: [{ kind: "answer", dial: "known", split: 0, side: "low" }],
};

export const stepsForAntojo = (value: unknown): Step[] => (typeof value === "string" && ANTOJO_STEPS[value] ? ANTOJO_STEPS[value] : []);

/**
 * «Más como esto» from a recommended card in Hoy (FIL-I60-6): Para ti opened with the mood its
 * genres point to (the most telling genre wins), or plain Para ti when none fits. Genre names as
 * the catalog stores them: es-MX for movies, TMDB's English for TV-only ones.
 */
const GENRE_ANTOJO: ReadonlyArray<[string, readonly string[]]> = [
  ["miedo", ["terror"]],
  ["reir", ["comedia"]],
  ["adrenalina", ["accion", "aventura", "suspense", "action & adventure", "crimen"]],
  ["pensar", ["ciencia ficcion", "documental", "historia", "misterio", "belica", "sci-fi & fantasy", "war & politics"]],
  ["llorar", ["drama", "romance"]],
];

const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export const moreLikeHref = (genreNames: readonly string[]) => {
  const folded = new Set(genreNames.map(fold));
  const antojo = GENRE_ANTOJO.find(([, genres]) => genres.some((genre) => folded.has(genre)))?.[0];
  return antojo ? `/para-ti?antojo=${antojo}` : "/para-ti";
};
