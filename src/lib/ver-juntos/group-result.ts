import { MIN_FINISHED_FOR_RESULT } from "@/lib/ver-juntos/group";

/**
 * FIL-I94-3 · the result of a group room in two levels: what everyone who finished said yes to, and
 * «Casi» (most said yes, not all). Pure rules; only counts leave, never who said what.
 */

/** card id → voter key → answer. */
export type GroupVotes = Map<string, Map<string, boolean>>;

export type CardScore = { cardId: string; yes: number; of: number };

export type GroupResult = {
  /** People who answered the whole deck. */
  finished: number;
  /** Cards every finished person said yes to, in deck order. */
  everyone: CardScore[];
  /** Cards most said yes to but not all («4 de 5»), most yes first. */
  casi: CardScore[];
  /** When `everyone` is empty: the cards that pleased most (at least one yes), most yes first. */
  liked: CardScore[];
};

export const CASI_MAX = 6;
export const LIKED_MAX = 3;

/** A person finished once they answered every card of the round. */
export const hasFinished = (voter: string, cardIds: readonly string[], votes: GroupVotes): boolean =>
  cardIds.length > 0 && cardIds.every((id) => votes.get(id)?.has(voter));

export const groupResultOf = (cardIds: readonly string[], votes: GroupVotes, voters: readonly string[]): GroupResult => {
  const done = voters.filter((voter) => hasFinished(voter, cardIds, votes));
  const empty: GroupResult = { finished: done.length, everyone: [], casi: [], liked: [] };
  if (done.length < MIN_FINISHED_FOR_RESULT) return empty;
  const scores: CardScore[] = cardIds.map((cardId) => ({
    cardId,
    yes: done.filter((voter) => votes.get(cardId)?.get(voter) === true).length,
    of: done.length,
  }));
  const byYes = (a: CardScore, b: CardScore) => b.yes - a.yes; // stable: keeps deck order on ties
  const everyone = scores.filter((s) => s.yes === s.of);
  const casi = scores
    .filter((s) => s.yes < s.of && s.yes >= MIN_FINISHED_FOR_RESULT)
    .sort(byYes)
    .slice(0, CASI_MAX);
  const liked = everyone.length > 0 ? [] : scores.filter((s) => s.yes >= 1).sort(byYes).slice(0, LIKED_MAX);
  return { finished: done.length, everyone, casi, liked };
};

/** «4 de 5 dijeron sí». */
export const yesLabel = (score: Pick<CardScore, "yes" | "of">): string => `${score.yes} de ${score.of} dijeron sí`;
