import { TRAIT_COUNT } from "@/lib/adn/traits";
import { DIMS, type FeatureSpace } from "@/lib/lectura/features";
import { buildPool, nextQuestion, scoresAfter, TAU, type Pool, type SessionCandidate, type Step } from "@/lib/sesion/engine";
import type { LabQuestion, SessionFactory, SessionModel, Side } from "@/lib/lab/simulate";
import type { LabTitle } from "@/lib/lab/types";

/**
 * FIL-I65-4 · the real session engine as the lab's session model. Like the page, the session runs
 * over the person's candidates: the best SESSION_POOL titles of the base ranking. A hidden title
 * outside them cannot be reached by answers and keeps its base place behind them.
 */
export const SESSION_POOL = 800;

type State = { steps: Step[]; scores: Float64Array };

export const engineSessionFactory =
  (space: FeatureSpace): SessionFactory<State> =>
  (pool: readonly LabTitle[]) => {
    let subset: number[] = [];
    let sessionPool: Pool | null = null;
    let outside = new Float64Array(0);
    let position = new Int32Array(0);

    const full = (inner: Float64Array) => {
      const out = Float64Array.from(outside);
      subset.forEach((at, k) => {
        out[at] = inner[k]!;
      });
      return out;
    };

    const model: SessionModel<State> = {
      start: (base) => {
        const order = Array.from({ length: pool.length }, (_, at) => at)
          .filter((at) => Number.isFinite(base[at]!))
          .sort((a, b) => base[b]! - base[a]! || a - b);
        subset = order.slice(0, SESSION_POOL);
        position = new Int32Array(pool.length).fill(-1);
        subset.forEach((at, k) => {
          position[at] = k;
        });
        // Everything outside the session sits below it, in its base order.
        outside = Float64Array.from(base, (value) => (Number.isFinite(value) ? value - 1e6 : Number.NEGATIVE_INFINITY));
        const candidates: SessionCandidate[] = subset.map((at) => {
          const title = pool[at]!;
          const row = space.index.get(title.id);
          const traits = row != null && space.read[row] ? Array.from(space.data.subarray(row * DIMS, row * DIMS + TRAIT_COUNT)) : null;
          return {
            id: title.id,
            tmdbId: 0,
            kind: "MOVIE",
            name: "",
            year: title.year,
            runtimeMinutes: title.runtimeMinutes,
            posterPath: null,
            posterAmbient: null,
            imdbRating: title.imdbRating,
            rtScore: null,
            platform: null,
            onMine: true,
            saved: false,
            recent: false,
            known: Math.log10((title.imdbVotes ?? 0) + 10),
            traits,
            base: base[at]!,
          };
        });
        sessionPool = buildPool(candidates);
        // The base is already standardized by the ranking; the engine scales it by TAU.
        sessionPool.base.set(Float64Array.from(candidates, (candidate) => TAU * candidate.base));
        return { steps: [], scores: full(scoresAfter(sessionPool, [])) };
      },
      next: (state) => {
        const question = nextQuestion(sessionPool!, state.steps);
        return question ? { dial: question.dial, split: question.split } : null;
      },
      answer: (state, question, side) => {
        const steps: Step[] = [
          ...state.steps,
          side === "skip" ? { kind: "skip", dial: question.dial } : { kind: "answer", dial: question.dial, split: question.split, side },
        ];
        return { steps, scores: full(scoresAfter(sessionPool!, steps)) };
      },
      scores: (state) => state.scores,
      sideOf: (index: number, question: LabQuestion): Side | null => {
        const k = position[index]!;
        if (k < 0) return null;
        const value = sessionPool!.dials.get(question.dial)?.[k];
        return value == null || Number.isNaN(value) ? null : value >= question.split ? "high" : "low";
      },
    };
    return model;
  };
