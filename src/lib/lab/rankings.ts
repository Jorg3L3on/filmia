import { imdbOrder, popularityOrder } from "@/lib/lab/baselines";
import { PARA_TI_TODAY_ID, PARA_TI_TODAY_LABEL, paraTiTodayRanker } from "@/lib/lab/para-ti-today";
import { LECTURA_ID, LECTURA_LABEL, lecturaRanker } from "@/lib/lab/lectura-ranker";
import type { Ranker } from "@/lib/lab/types";

/**
 * FIL-I65-1 · every ranking the lab tests, in the order the report shows them. A ranking that
 * reads the person is built per account; the baselines are the same for everyone.
 */
export type LabRanking = {
  id: string;
  label: string;
  forAccount(userId: string, now: Date): Ranker | Promise<Ranker>;
};

const same = (ranker: Ranker): LabRanking => ({ id: ranker.id, label: ranker.label, forAccount: () => ranker });

export const LAB_RANKINGS: readonly LabRanking[] = [
  { id: PARA_TI_TODAY_ID, label: PARA_TI_TODAY_LABEL, forAccount: paraTiTodayRanker },
  { id: LECTURA_ID, label: LECTURA_LABEL, forAccount: lecturaRanker },
  same(imdbOrder),
  same(popularityOrder),
];

/**
 * FIL-I65-4 · sessions the lab simulates on top of La lectura: five answers given the way the
 * hidden title would, and the same with one answer in five wrong. The row counts where the hidden
 * title is after the fifth answer.
 */
export type LabSession = { id: string; label: string; answers: number; noise: number };

export const LAB_SESSIONS: readonly LabSession[] = [
  { id: "lectura-5", label: "La lectura + 5 respuestas", answers: 5, noise: 0 },
  { id: "lectura-5-ruido", label: "Igual, con 1 de 5 mal", answers: 5, noise: 0.2 },
];

/** id → label of every registered ranking and session (the stored report may only name these). */
export const labRankingLabels = () =>
  new Map([...LAB_RANKINGS, ...LAB_SESSIONS].map((ranking) => [ranking.id, ranking.label]));
