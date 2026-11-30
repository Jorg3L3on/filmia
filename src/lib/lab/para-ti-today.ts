import { buildAffinityScorer } from "@/lib/tonight/affinity";
import { loadAffinityLibrary } from "@/lib/affinity-store";
import { scoreCandidate } from "@/lib/para-ti/rank";
import { loadParaTiLabCandidates } from "@/lib/para-ti/store";
import { buildParaTiTaste, rulesTone } from "@/lib/para-ti/taste";
import type { Ranker } from "@/lib/lab/types";

/**
 * FIL-I65-1 · today's Para ti as a lab ranking, so the new engine has a number to beat. It rebuilds
 * the person's taste from the evidence of each fold (the hidden titles left out), scores every
 * candidate today's Para ti could deal them (all antojos merged, filters off, no daily jitter
 * advantage: one fixed seed) and puts everything it could never deal after them.
 *
 * Removed with the old engine in FIL-I65-6; IMDb and popularity order stay as baselines.
 */

export const PARA_TI_TODAY_ID = "para-ti-hoy";
export const PARA_TI_TODAY_LABEL = "Para ti de hoy";

export const paraTiTodayRanker = async (userId: string, now: Date): Promise<Ranker> => {
  const [{ rows, library, tones, events }, candidates] = await Promise.all([
    loadAffinityLibrary(userId, now),
    loadParaTiLabCandidates(userId),
  ]);
  const byId = new Map(candidates.map((candidate) => [candidate.catalogId, candidate]));
  return {
    id: PARA_TI_TODAY_ID,
    label: PARA_TI_TODAY_LABEL,
    score: ({ hidden, pool }) => {
      const kept = library.filter((_, index) => !hidden.has(rows[index]!.catalogId));
      const taste = buildParaTiTaste(kept, events, now, (title) => tones.get(title.id) ?? rulesTone(title));
      const scorer = taste?.scorer ?? buildAffinityScorer(kept, events, now);
      return Float64Array.from(pool, (title) => {
        const candidate = byId.get(title.id);
        return candidate ? scoreCandidate(candidate, scorer, "lab", null, taste) : Number.NEGATIVE_INFINITY;
      });
    },
  };
};
