/**
 * Buscar's result list (FIL-IDEA65, step 1): which title wins clearly, and
 * which part of a title (or its original title) matches what was typed.
 * Pure: no screen uses it yet.
 */

import type { Platform } from "@/db";
import { primaryAvailabilityPlatform } from "@/lib/streaming-platforms";
import type { WatchProviderOffer } from "@/lib/watch-providers";

export type MatchCandidate = {
  name: string;
  originalName: string | null;
};

export type MatchPart = { text: string; match: boolean };

/** Lowercase, no accents, no punctuation runs: «Amélie!» -> «amelie». */
export const foldSearchText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** 3 = whole title, 2 = title starts with it, 1 = it appears inside, 0 = no. */
const score = (title: string, query: string) => {
  const t = foldSearchText(title);
  const q = foldSearchText(query);
  if (!q || !t) return 0;
  if (t === q) return 3;
  if (t.startsWith(q)) return 2;
  if (t.includes(q)) return 1;
  return 0;
};

const bestScore = (c: MatchCandidate, query: string) =>
  Math.max(score(c.name, query), c.originalName ? score(c.originalName, query) : 0);

/** A query this short never crowns a winner: too many titles share it. */
export const MIN_WINNER_QUERY_LENGTH = 3;

/**
 * Index of the title that wins clearly: it matches the whole query as an
 * entire title, or it is the only one that starts with it. Otherwise null
 * (no card). Candidates come in the order TMDB ranks them.
 */
export const pickClearWinner = (candidates: MatchCandidate[], query: string): number | null => {
  if (foldSearchText(query).length < MIN_WINNER_QUERY_LENGTH) return null;
  const scores = candidates.map((c) => bestScore(c, query));
  const top = Math.max(0, ...scores);
  if (top < 2) return null;
  const leaders = scores.flatMap((s, i) => (s === top ? [i] : []));
  if (top === 3) return leaders.length === 1 ? leaders[0] : null;
  return leaders.length === 1 ? leaders[0] : null;
};

/** Splits `text` into parts, marking where `query` matches (accent-blind). */
export const markMatch = (text: string, query: string): MatchPart[] => {
  const q = foldSearchText(query);
  if (!q) return [{ text, match: false }];
  // Fold char by char so indexes stay aligned with the original text.
  const chars = Array.from(text);
  const folded = chars.map((ch) => foldSearchText(ch) || (/\s/.test(ch) ? " " : ""));
  let flat = "";
  const map: number[] = [];
  folded.forEach((f, i) => {
    for (const _ of f) {
      flat += _;
      map.push(i);
    }
  });
  const at = flat.indexOf(q);
  if (at === -1) return [{ text, match: false }];
  const start = map[at];
  const end = map[at + q.length - 1] + 1;
  const parts: MatchPart[] = [
    { text: chars.slice(0, start).join(""), match: false },
    { text: chars.slice(start, end).join(""), match: true },
    { text: chars.slice(end).join(""), match: false },
  ];
  return parts.filter((p) => p.text.length > 0);
};

/**
 * What a row shows under the title: the original title, only when it differs
 * and it is where the query matched (the title itself does not match).
 */
export const originalTitleMatch = (c: MatchCandidate, query: string): MatchPart[] | null => {
  if (!c.originalName) return null;
  if (foldSearchText(c.originalName) === foldSearchText(c.name)) return null;
  if (score(c.name, query) > 0) return null;
  if (score(c.originalName, query) === 0) return null;
  return markMatch(c.originalName, query);
};

/** The one platform a result shows: one of yours first, else the first, drawn as an outline. */
export type SearchPlatformChoice = { platform: Platform; mine: boolean } | null;

export const chooseSearchPlatform = (
  flatrate: readonly Pick<WatchProviderOffer, "providerId" | "name">[] | null | undefined,
  userPlatforms: readonly Platform[],
): SearchPlatformChoice => {
  const list = flatrate ?? [];
  const mine = primaryAvailabilityPlatform(list, null, userPlatforms);
  if (mine && userPlatforms.includes(mine)) return { platform: mine, mine: true };
  const first = primaryAvailabilityPlatform(list, null);
  return first ? { platform: first, mine: false } : null;
};
