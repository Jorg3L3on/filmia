import type { TitleKind } from "@/db/schema";
import type { AntojoId } from "@/lib/para-ti/antojos";
import { FAVORITAS_SLUG } from "@/lib/list-slugs";
import type { Portrait } from "@/lib/gusto/portrait";
import { normalizeName } from "@/lib/gusto/portrait";
import { ANTOJO_TONE, TONE_BAR } from "@/lib/tone/antojo-tone";
import type { ToneProfile } from "@/lib/tone/rules";
import type { TonightTitle } from "@/lib/tonight/types";

/**
 * Para ti's per-person candidates (FIL-I64-4), pure: which library titles and directors seed the
 * search, how a Claude proposal is checked against TMDB, which antojos a found title belongs to,
 * and the caps of one run. `candidates-store.ts` plugs in TMDB and Postgres.
 */

/** People per nightly run: active in the last 14 days, stalest first. */
export const CANDIDATE_MAX_PEOPLE = 5;
/** The active window before FIL-58; /admin now decides (default 0: everyone). */
export const CANDIDATE_ACTIVE_DAYS = 14;
/** Caps of one run (all people together). */
export const CANDIDATE_MAX_NEW_CATALOG = 250;
export const CANDIDATE_MAX_TMDB_CALLS = 1500;
export const CANDIDATE_MAX_SECONDS = 200;
/** What each person should reach per toned antojo after the first week of runs. */
export const CANDIDATE_TARGET = 150;
/** Seeds: liked titles (≥ 8 or Favoritas) and directors (mean ≥ 8 over ≥ 2 rated). */
export const SEED_TITLES = 16;
export const SEED_DIRECTORS = 10;
const SEED_MIN_RATING = 8;
const DIRECTOR_MIN_RATED = 2;
/** «Joya escondida»: fewer votes than its shared pool allows (movies / series). */
export const JOYA_MAX_VOTES: Record<TitleKind, number> = { MOVIE: 5000, SERIES: 1500 };
/** Claude's proposals: titles asked per person × toned antojo. */
export const PROPOSALS_PER_REQUEST = 40;
export const PROPOSAL_MAX_REQUESTS_PER_RUN = 25;

export const TONED_ANTOJOS = ["reir", "llorar", "miedo", "adrenalina", "pensar"] as const satisfies readonly AntojoId[];
export type TonedAntojo = (typeof TONED_ANTOJOS)[number];

export type CandidateSource = "recs" | "director" | "claude";

export type SeedTitle = { tmdbId: number; kind: TitleKind; name: string; vein: string | null };
export type SeedDirector = { personId: number; name: string; vein: string | null };

type LibraryEntry = { title: TonightTitle; tmdbId: number; kind: TitleKind };

const isLiked = (title: TonightTitle) =>
  title.watchedAt != null && ((title.rating ?? 0) >= SEED_MIN_RATING || title.listSlugs.includes(FAVORITAS_SLUG));

/** The vein a library title or director belongs to, from the portrait's anchors and directors. */
export const veinOfTitle = (portrait: Portrait | null, name: string) => {
  if (!portrait) return null;
  const target = normalizeName(name);
  return portrait.veins.find((vein) => vein.anchors.some((anchor) => normalizeName(anchor) === target))?.id ?? null;
};

export const veinOfDirector = (portrait: Portrait | null, name: string) => {
  if (!portrait) return null;
  const target = normalizeName(name);
  return portrait.veins.find((vein) => vein.features.directors.some((director) => normalizeName(director) === target))?.id ?? null;
};

/**
 * Up to SEED_TITLES loved titles for tonight: vein anchors first when there is a portrait, then the
 * rest in turn, a different window each night (`night` = days since epoch), so a week of runs
 * seeds from the whole liked history, not the same sixteen.
 */
export const pickSeedTitles = (library: readonly LibraryEntry[], portrait: Portrait | null, night = 0): SeedTitle[] => {
  const liked = library
    .filter(({ title }) => isLiked(title))
    .map(({ title, tmdbId, kind }) => ({ tmdbId, kind, name: title.name, vein: veinOfTitle(portrait, title.name), title }))
    .sort(
      (a, b) =>
        Number(b.vein != null) - Number(a.vein != null) ||
        (b.title.rating ?? 0) - (a.title.rating ?? 0) ||
        (b.title.watchedAt?.getTime() ?? 0) - (a.title.watchedAt?.getTime() ?? 0) ||
        a.tmdbId - b.tmdbId,
    );
  if (liked.length <= SEED_TITLES) return liked.map(({ tmdbId, kind, name, vein }) => ({ tmdbId, kind, name, vein }));
  const start = (night * SEED_TITLES) % liked.length;
  const window = [...liked.slice(start), ...liked.slice(0, start)].slice(0, SEED_TITLES);
  return window.map(({ tmdbId, kind, name, vein }) => ({ tmdbId, kind, name, vein }));
};

/** Days since epoch: which window of seeds a night uses. */
export const nightIndex = (now: Date) => Math.floor(now.getTime() / (24 * 60 * 60 * 1000));

/** Up to SEED_DIRECTORS directors the person rates 8 or more on average over 2+ rated titles. */
export const pickSeedDirectors = (library: readonly LibraryEntry[], portrait: Portrait | null): SeedDirector[] => {
  const byPerson = new Map<number, { name: string; ratings: number[] }>();
  for (const { title } of library) {
    if (title.watchedAt == null || title.rating == null) continue;
    for (const person of title.people) {
      if (person.role !== "director") continue;
      const entry = byPerson.get(person.id) ?? { name: person.name, ratings: [] };
      entry.ratings.push(title.rating);
      byPerson.set(person.id, entry);
    }
  }
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  return [...byPerson.entries()]
    .filter(([, entry]) => entry.ratings.length >= DIRECTOR_MIN_RATED && mean(entry.ratings) >= SEED_MIN_RATING)
    .sort((a, b) => mean(b[1].ratings) - mean(a[1].ratings) || b[1].ratings.length - a[1].ratings.length)
    .slice(0, SEED_DIRECTORS)
    .map(([personId, entry]) => ({ personId, name: entry.name, vein: veinOfDirector(portrait, entry.name) }));
};

/** The toned antojos a title's tone passes, plus «joya» when it is little known. */
export const antojosFor = (tone: ToneProfile, kind: TitleKind, votes: number | null): AntojoId[] => {
  const out: AntojoId[] = TONED_ANTOJOS.filter((antojo) => {
    const axis = ANTOJO_TONE[antojo]!;
    return tone[axis] >= TONE_BAR[axis];
  });
  if (votes != null && votes > 0 && votes <= JOYA_MAX_VOTES[kind]) out.push("joya");
  return out;
};

export type Proposal = { title: string; year: number; kind: TitleKind };

export type SearchHit = { tmdbId: number; kind: TitleKind; enName: string; originalName: string | null; year: number | null; posterPath: string | null };

/**
 * A Claude proposal is kept only on an exact, case-insensitive title match (English or original)
 * with the same year (±1) and a poster. Anything else is dropped: Claude may misremember.
 */
export const resolveProposal = (proposal: Proposal, hits: readonly SearchHit[]): SearchHit | null => {
  const wanted = normalizeName(proposal.title);
  return (
    hits.find(
      (hit) =>
        hit.kind === proposal.kind &&
        hit.posterPath != null &&
        hit.year != null &&
        Math.abs(hit.year - proposal.year) <= 1 &&
        (normalizeName(hit.enName) === wanted || (hit.originalName != null && normalizeName(hit.originalName) === wanted)),
    ) ?? null
  );
};

/** Claude's list of proposals, read defensively. */
export const parseProposals = (raw: unknown): Proposal[] => {
  const list = raw && typeof raw === "object" && Array.isArray((raw as { titles?: unknown }).titles) ? (raw as { titles: unknown[] }).titles : [];
  return list.flatMap((item) => {
    const record = (item ?? {}) as Record<string, unknown>;
    const title = typeof record.title === "string" ? record.title.trim().slice(0, 200) : "";
    const year = typeof record.year === "number" && Number.isInteger(record.year) ? record.year : NaN;
    const kind: TitleKind | null =
      record.kind === "SERIES" || record.kind === "serie" ? "SERIES" : record.kind === "MOVIE" || record.kind === "pelicula" ? "MOVIE" : null;
    return title && year >= 1900 && year <= 2100 && kind ? [{ title, year, kind }] : [];
  }).slice(0, PROPOSALS_PER_REQUEST);
};

/** Run budget shared by every person of one run. */
export type CandidateBudget = { newCatalog: number; tmdbCalls: number; deadline: number };

export const newBudget = (now: number): CandidateBudget => ({
  newCatalog: CANDIDATE_MAX_NEW_CATALOG,
  tmdbCalls: CANDIDATE_MAX_TMDB_CALLS,
  deadline: now + CANDIDATE_MAX_SECONDS * 1000,
});

export const budgetLeft = (budget: CandidateBudget, now: number) => budget.tmdbCalls > 0 && now < budget.deadline;

export type ListedTitle = {
  tmdbId: number;
  kind: TitleKind;
  name: string;
  originalName: string | null;
  year: number | null;
  posterPath: string | null;
  voteCount: number;
  genreIds: readonly number[];
  originalLanguage: string | null;
  source: CandidateSource;
  seed: string;
  vein: string | null;
  /** Set only for a Claude proposal: the antojo it was asked for. */
  antojo?: AntojoId;
};

/**
 * Before anything is materialized: keep one entry per title (the first source wins: Claude,
 * then recommendations, then directors), drop what the person owns or dismissed, and drop
 * posterless titles.
 */
export const prefilterListed = (
  listed: readonly ListedTitle[],
  blocked: (item: ListedTitle) => boolean,
): ListedTitle[] => {
  const order: Record<CandidateSource, number> = { claude: 0, recs: 1, director: 2 };
  const seen = new Set<string>();
  return [...listed]
    .sort((a, b) => order[a.source] - order[b.source])
    .filter((item) => {
      const key = `${item.kind}:${item.tmdbId}${item.antojo ? `:${item.antojo}` : ""}`;
      if (seen.has(key) || !item.posterPath || blocked(item)) return false;
      seen.add(key);
      return true;
    });
};
