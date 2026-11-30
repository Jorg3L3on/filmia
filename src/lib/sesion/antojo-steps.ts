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
