/**
 * Buscar's poster wall (FIL-I98): which title wins clearly, which part of a
 * title (or its original title) matches what was typed, and which platform it
 * shows. Pure.
 */

import type { Platform } from "@/db";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import type { SearchResultFacts } from "@/lib/search-result-facts";
import { matchWatchProviderPlatform } from "@/lib/streaming-platforms";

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

/** A leading article does not count: «padrino» is the whole of «El Padrino», «matrix» of «The Matrix». */
const LEADING_ARTICLE = /^(?:el|la|los|las|lo|un|una|unos|unas|the|a|an|le|les|l) (?=.)/;
const withoutArticle = (value: string) => foldSearchText(value).replace(LEADING_ARTICLE, "");

/** 3 = whole title, 2 = title starts with it, 1 = it appears inside, 0 = no. */
const rank = (t: string, q: string) => {
  if (!q || !t) return 0;
  if (t === q) return 3;
  if (t.startsWith(q)) return 2;
  if (t.includes(q)) return 1;
  return 0;
};

/** As typed, or with the leading articles dropped when what is left is still a real query («la la» stays as typed). */
const score = (title: string, query: string) => {
  const asTyped = rank(foldSearchText(title), foldSearchText(query));
  const q = withoutArticle(query);
  return q.length < MIN_WINNER_QUERY_LENGTH ? asTyped : Math.max(asTyped, rank(withoutArticle(title), q));
};

const bestScore = (c: MatchCandidate, query: string) =>
  Math.max(score(c.name, query), c.originalName ? score(c.originalName, query) : 0);

/** A query this short never crowns a winner: too many titles share it. */
export const MIN_WINNER_QUERY_LENGTH = 3;

/** A title that only starts with the query wins from TMDB's first places, never from far down the list. */
const STARTS_WITH_WINNER_REACH = 3;

/**
 * Index of the title that wins clearly: the only one whose entire title is the
 * query, or the only one that starts with it when TMDB also ranks it among its
 * first three. Otherwise null (no card). Candidates come in TMDB's order.
 */
export const pickClearWinner = (candidates: MatchCandidate[], query: string): number | null => {
  if (foldSearchText(query).length < MIN_WINNER_QUERY_LENGTH) return null;
  const scores = candidates.map((c) => bestScore(c, query));
  const top = Math.max(0, ...scores);
  if (top < 2) return null;
  const leaders = scores.flatMap((s, i) => (s === top ? [i] : []));
  if (leaders.length !== 1) return null;
  return top === 3 || leaders[0] < STARTS_WITH_WINNER_REACH ? leaders[0] : null;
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

/**
 * A long original title shows from the word that holds the match, so what was
 * typed stays in view on one line: «…Autobahn[poli]zei».
 */
export const clipToMatch = (parts: MatchPart[], lead = 10): MatchPart[] => {
  const [first, ...rest] = parts;
  if (!first || first.match || rest.length === 0 || first.text.length <= lead) return parts;
  const word = first.text.slice(first.text.search(/\S*$/));
  return [{ text: `…${word}`, match: false }, ...rest];
};

/** The one platform a result shows: one of yours first (bright), else the first one (dim). */
export type SearchPlatform = { platform: Platform | null; name: string; mine: boolean };

export const searchPlatformOf = (
  facts: Pick<SearchResultFacts, "minePlatform" | "platform" | "providersPending"> | null | undefined,
): SearchPlatform | null => {
  // Still checking TMDB: wait, so a title never flips from «another» to «yours».
  if (!facts || facts.providersPending) return null;
  if (facts.minePlatform) {
    return { platform: facts.minePlatform, name: PLATFORM_SERVICE_LABEL[facts.minePlatform], mine: true };
  }
  if (!facts.platform) return null;
  return {
    platform: matchWatchProviderPlatform({ providerId: -1, name: facts.platform }),
    name: facts.platform,
    mine: false,
  };
};
