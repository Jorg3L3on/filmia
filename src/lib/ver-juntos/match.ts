import type { Platform, TitleKind } from "@/db/enums";
import { PLATFORM_SEARCH_URL, platformTitleUrl, type WatchIds } from "@/lib/provider-links";
import type { RoomState, Voter } from "@/lib/ver-juntos/core";

/**
 * FIL-I68-5 · pure rules of the result: who agreed, what matched, which service both have. It only
 * ever returns aggregates and the cards both said yes to: a single vote of the other person never
 * leaves this module.
 */

export type CardVotes = Map<string, { host?: boolean; guest?: boolean }>;

/** Share (0 to 100) of the cards both answered where both gave the same answer; `null` before there is one. */
export const compatibilityOf = (cardIds: readonly string[], votes: CardVotes): number | null => {
  let both = 0;
  let agreed = 0;
  for (const id of cardIds) {
    const vote = votes.get(id);
    if (vote?.host === undefined || vote.guest === undefined) continue;
    both += 1;
    if (vote.host === vote.guest) agreed += 1;
  }
  return both === 0 ? null : Math.round((agreed / both) * 100);
};

/** The cards both said yes to, in deck order. */
export const matchedCardIds = (cardIds: readonly string[], votes: CardVotes): string[] =>
  cardIds.filter((id) => {
    const vote = votes.get(id);
    return vote?.host === true && vote.guest === true;
  });

export type RoomProgress = { joined: boolean; total: number; hostVoted: number; guestVoted: number };

/** Where the room stands for `viewer`: finishing first means waiting, finishing second means the result. */
export const roomStateOf = (progress: RoomProgress, viewer: Voter): RoomState => {
  if (!progress.joined) return "esperando-invitado";
  const done = (n: number) => progress.total > 0 && n >= progress.total;
  const mine = viewer === "host" ? progress.hostVoted : progress.guestVoted;
  if (!done(mine)) return "votando";
  return done(progress.hostVoted) && done(progress.guestVoted) ? "resultado" : "esperando-al-otro";
};

/**
 * The service both can use: first of the title's flatrate platforms that is in every list that is
 * not empty (an empty list is a guest without an account or someone who never set theirs: it
 * narrows nothing). `null` when no service fits both.
 */
export const commonPlatform = (
  host: readonly Platform[],
  guest: readonly Platform[],
  onTitle: readonly Platform[],
): Platform | null =>
  onTitle.find((platform) => (host.length === 0 || host.includes(platform)) && (guest.length === 0 || guest.includes(platform))) ?? null;

/** The button's address: the title's own page on that service, else the service's search, else nothing. */
export const matchHref = (
  platform: Platform | null,
  kind: TitleKind,
  title: string,
  ids: WatchIds | null | undefined,
): string | null => {
  if (!platform) return null;
  return platformTitleUrl(platform, ids, kind) ?? PLATFORM_SEARCH_URL[platform]?.(encodeURIComponent(title)) ?? null;
};
