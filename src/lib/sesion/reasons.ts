import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { DIALS, standoutTraits, type Bet, type Pool, type Step } from "@/lib/sesion/engine";

/**
 * FIL-I65-5 · one true reason per card, from the engine's data only: what the person said in this
 * session, a fact from their library (they saved it, it just arrived on their platform) or the
 * traits that set the title apart. It never claims a mood the person did not state and never
 * cites another title. Pure.
 */

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const dialOf = new Map(DIALS.map((dial) => [dial.key, dial]));

export const reasonFor = (pool: Pool, index: number, steps: readonly Step[], kind?: Bet["kind"]): string => {
  const candidate = pool.candidates[index]!;
  const where = candidate.platform ? PLATFORM_SERVICE_LABEL[candidate.platform] : null;
  if (kind === "guardada" || candidate.saved) return where ? `La guardaste y está en ${where}.` : "La guardaste.";
  const matched = steps.flatMap((step) => {
    if (step.kind !== "answer") return [];
    const value = pool.dials.get(step.dial)?.[index];
    if (value == null || Number.isNaN(value)) return [];
    const onSide = step.side === "high" ? value >= step.split : value < step.split;
    const dial = dialOf.get(step.dial);
    return onSide && dial ? [lower(dial.sides[step.side === "high" ? 1 : 0])] : [];
  });
  if (matched.length > 0) return `Como pediste: ${matched.slice(-3).join(", ")}.`;
  if (candidate.recent && where) return `Llegó hace poco a ${where}.`;
  const standout = standoutTraits(pool, index).map((trait) => dialOf.get(trait.key)!.sides[1]);
  if (kind === "sorpresa") return standout.length > 0 ? `Poco conocida y ${lower(standout[0]!)}.` : "Poco conocida y cerca de tu gusto.";
  if (standout.length === 2) return `${upper(standout[0]!)} y ${lower(standout[1]!)}.`;
  if (standout.length === 1) return `${upper(standout[0]!)}.`;
  return where ? `Cerca de tu gusto, en ${where}.` : "Cerca de tu gusto.";
};
