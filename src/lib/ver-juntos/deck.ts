import { affinityScore } from "@/lib/tonight/affinity";
import { rankForGroup, type GroupCandidate, type GroupMember } from "@/lib/tonight/group";
import { DECK_SIZE, type CardSource } from "@/lib/ver-juntos/core";

/**
 * FIL-I68-3 · the fixed deck of a room. Pure: the store loads libraries, lists and candidates.
 *
 * Both people get the same cards in the same order: first what is in the two «Quiero ver»
 * («ambos»), then what is new on a platform each of them has («plataformas»). Never a title
 * either of them already watched. When those two groups cannot fill the deck it is topped up
 * with titles at least one of them can stream (still «plataformas»), after everything else.
 * Inside each group the order comes from the group scorer
 * (`rankForGroup`, the one «Qué vemos juntos» uses, untouched); with fewer than two taste
 * profiles (a guest without an account) it falls back to the one profile there is, and then to
 * popularity. Every tie is broken by catalog id so the same input gives the same deck.
 */

export type DeckCandidate = GroupCandidate & {
  /** In the «Quiero ver» of both people. */
  inBoth: boolean;
  /** Tie-break when no taste profile can rank it (IMDb votes). */
  popularity: number;
};

export type DeckEntry = { catalogId: string; source: CardSource };

const byId = (a: { catalogId: string }, b: { catalogId: string }) => (a.catalogId < b.catalogId ? -1 : a.catalogId > b.catalogId ? 1 : 0);

const byPopularity = (a: DeckCandidate, b: DeckCandidate) => b.popularity - a.popularity || byId(a, b);

/** On a platform each person has; someone with no platforms set does not narrow it. */
const onPlatformsOfBoth = (candidate: DeckCandidate, members: readonly GroupMember[]) =>
  members.every((member) => member.platforms.length === 0 || candidate.platforms.some((p) => member.platforms.includes(p)));

/** Best first. `pool` is already sorted by id, so equal scores keep a stable order. */
const rankPool = (members: readonly GroupMember[], pool: readonly DeckCandidate[]): DeckCandidate[] => {
  if (pool.length === 0) {
    return [];
  }
  const grouped = rankForGroup(
    members,
    pool.map((candidate) => ({ ...candidate, inList: false })),
    { limit: pool.length, anyPlatform: true },
  );
  if (grouped.status === "ok") {
    const byCatalog = new Map(pool.map((candidate) => [candidate.catalogId, candidate]));
    const ranked = grouped.picks.map((pick) => byCatalog.get(pick.catalogId)!);
    const taken = new Set(ranked.map((candidate) => candidate.catalogId));
    // Vetoed by someone: still a card (the deck must be full), but after everything they would like.
    return [...ranked, ...pool.filter((candidate) => !taken.has(candidate.catalogId)).sort(byPopularity)];
  }
  const scored = members.filter((member) => member.scorer);
  if (scored.length === 1) {
    const scorer = scored[0].scorer!;
    const value = new Map(pool.map((candidate) => [candidate.catalogId, affinityScore(scorer, candidate.title).normalized]));
    return [...pool].sort((a, b) => value.get(b.catalogId)! - value.get(a.catalogId)! || byPopularity(a, b));
  }
  return [...pool].sort(byPopularity);
};

/**
 * The deck for two people: at most `size` cards, «ambos» first. `exclude` holds the catalog ids
 * of earlier rounds so they never come back.
 */
export const composeDeck = (
  members: readonly GroupMember[],
  candidates: readonly DeckCandidate[],
  size: number = DECK_SIZE,
  exclude: ReadonlySet<string> = new Set(),
): DeckEntry[] => {
  const watchedByAnyone = new Set(members.flatMap((member) => [...member.watched]));
  const seen = new Set<string>();
  const eligible: DeckCandidate[] = [];
  for (const candidate of [...candidates].sort(byId)) {
    if (seen.has(candidate.catalogId) || watchedByAnyone.has(candidate.catalogId) || exclude.has(candidate.catalogId)) {
      continue;
    }
    seen.add(candidate.catalogId);
    eligible.push(candidate);
  }
  const both = eligible.filter((candidate) => candidate.inBoth);
  const fresh = eligible.filter((candidate) => !candidate.inBoth && onPlatformsOfBoth(candidate, members));
  // Only when the strict cards do not fill the deck: what at least one of them can stream.
  const theirs = new Set(members.flatMap((member) => member.platforms));
  const topUp = eligible.filter(
    (candidate) => !candidate.inBoth && !onPlatformsOfBoth(candidate, members) && candidate.platforms.some((p) => theirs.has(p)),
  );
  return [
    ...rankPool(members, both).map((candidate): DeckEntry => ({ catalogId: candidate.catalogId, source: "ambos" })),
    ...rankPool(members, fresh).map((candidate): DeckEntry => ({ catalogId: candidate.catalogId, source: "plataformas" })),
    ...rankPool(members, topUp).map((candidate): DeckEntry => ({ catalogId: candidate.catalogId, source: "plataformas" })),
  ].slice(0, size);
};
