import { loadAffinityLibrary } from "@/lib/affinity-store";
import { aiPortraitView, parsePortrait } from "@/lib/gusto/portrait";
import { buildRulesPortrait, rulesToneOf, withoutRepeats, type GustoView } from "@/lib/gusto/rules-portrait";
import { loadUserTaste } from "@/lib/gusto/store";

/**
 * «Tu gusto» for one person (FIL-I64-2/-3): Claude's portrait when there is one (FIL-I64-3), else
 * the rules portrait. Database only: no TMDB or Claude call while rendering.
 */
export const loadGustoView = async (userId: string, now = new Date()): Promise<GustoView> => {
  const [{ library }, stored] = await Promise.all([loadAffinityLibrary(userId, now), loadUserTaste(userId)]);
  // The rules reader of tone (genres and keywords); Claude's own portrait, when there is one, leads.
  const rules = buildRulesPortrait({ library, neverList: stored.neverList, corrections: stored.corrections, toneOf: rulesToneOf });
  const portrait = stored.portraitSource === "ai" ? parsePortrait(stored.portrait) : null;
  return withoutRepeats(portrait ? aiPortraitView(portrait, rules, stored.corrections) : rules);
};
