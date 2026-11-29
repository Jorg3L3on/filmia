import type { TitleKind } from "@/db/schema";
import type { AntojoId } from "@/lib/para-ti/antojos";
import {
  antojosFor,
  budgetLeft,
  newBudget,
  pickSeedDirectors,
  pickSeedTitles,
  prefilterListed,
  type CandidateBudget,
  type CandidateSource,
  type ListedTitle,
} from "@/lib/para-ti/candidates";
import type { Portrait } from "@/lib/gusto/portrait";
import type { ToneProfile } from "@/lib/tone/rules";
import type { TonightTitle } from "@/lib/tonight/types";

/**
 * One nightly fill of per-person candidates from TMDB (FIL-I64-4): recommendations of what each
 * person loved and the unseen work of directors they rate high. Needs no AI: with the master switch
 * off this still fills the store. Caps are shared by every person of the run; once a cap is hit the
 * run stops and the rest waits for tomorrow.
 */

export type CandidateRow = {
  catalogId: string;
  antojo: AntojoId;
  source: CandidateSource;
  vein: string | null;
  seed: string;
};

export type Materialized = { catalogId: string; created: boolean; tmdbCalls: number } | null;

export type FoundTitle = {
  catalogId: string;
  kind: TitleKind;
  tone: ToneProfile;
  votes: number | null;
  /** True when the person's confirmed never-list hides it (checked on the stored row: keywords too). */
  never: boolean;
};

export type FillDeps = {
  now: () => number;
  /** Which window of liked titles seeds tonight (`nightIndex`). */
  night?: number;
  /** Who runs tonight, already capped and ordered. */
  people: () => Promise<readonly string[]>;
  library: (userId: string) => Promise<ReadonlyArray<{ title: TonightTitle; tmdbId: number; kind: TitleKind }>>;
  portrait: (userId: string) => Promise<Portrait | null>;
  /** Owned, dismissed or a confirmed never-list value (kind, language, genre, animation). */
  blocked: (userId: string) => Promise<(item: ListedTitle) => boolean>;
  recommendations: (tmdbId: number, kind: TitleKind) => Promise<readonly Omit<ListedTitle, "source" | "seed" | "vein">[]>;
  directed: (personId: number) => Promise<readonly Omit<ListedTitle, "source" | "seed" | "vein">[]>;
  materialize: (item: ListedTitle, options: { allowCreate: boolean }) => Promise<Materialized>;
  found: (userId: string, catalogIds: readonly string[]) => Promise<readonly FoundTitle[]>;
  write: (userId: string, rows: readonly CandidateRow[]) => Promise<void>;
};

export type FillSummary = {
  people: number;
  listed: number;
  materialized: number;
  created: number;
  written: number;
  tmdbCalls: number;
  stoppedBy: "done" | "tmdb" | "time" | "catalog";
};

const stopReason = (budget: CandidateBudget, now: number): FillSummary["stoppedBy"] =>
  budget.tmdbCalls <= 0 ? "tmdb" : now >= budget.deadline ? "time" : "catalog";

/** Turn stored titles into rows: one per antojo its tone passes; never-list titles are dropped. */
export const rowsFor = (
  found: readonly FoundTitle[],
  meta: ReadonlyMap<string, Pick<ListedTitle, "source" | "seed" | "vein" | "antojo" | "voteCount">>,
) =>
  found.flatMap((title) => {
    if (title.never) return [];
    const info = meta.get(title.catalogId);
    if (!info) return [];
    const antojos = info.antojo ? [info.antojo] : antojosFor(title.tone, title.kind, title.votes ?? info.voteCount);
    return antojos.map((antojo) => ({ catalogId: title.catalogId, antojo, source: info.source, vein: info.vein, seed: info.seed }));
  });

/** Materialize listed titles under the shared budget; returns catalog id → listing. */
export const materializeAll = async (
  deps: Pick<FillDeps, "materialize" | "now">,
  listed: readonly ListedTitle[],
  budget: CandidateBudget,
  summary: Pick<FillSummary, "materialized" | "created" | "tmdbCalls">,
) => {
  const meta = new Map<string, ListedTitle>();
  for (const item of listed) {
    if (!budgetLeft(budget, deps.now())) break;
    const result = await deps.materialize(item, { allowCreate: budget.newCatalog > 0 });
    if (!result) continue;
    budget.tmdbCalls -= result.tmdbCalls;
    summary.tmdbCalls += result.tmdbCalls;
    if (result.created) {
      budget.newCatalog -= 1;
      summary.created += 1;
    }
    summary.materialized += 1;
    meta.set(result.catalogId, item);
  }
  return meta;
};

export const runCandidateFill = async (deps: FillDeps, budget = newBudget(deps.now())): Promise<FillSummary> => {
  const summary: FillSummary = { people: 0, listed: 0, materialized: 0, created: 0, written: 0, tmdbCalls: 0, stoppedBy: "done" };
  for (const userId of await deps.people()) {
    if (!budgetLeft(budget, deps.now())) {
      summary.stoppedBy = stopReason(budget, deps.now());
      break;
    }
    summary.people += 1;
    const [library, portrait, blocked] = await Promise.all([deps.library(userId), deps.portrait(userId), deps.blocked(userId)]);
    const listed: ListedTitle[] = [];
    for (const seed of pickSeedTitles(library, portrait, deps.night ?? 0)) {
      if (!budgetLeft(budget, deps.now())) break;
      const hits = await deps.recommendations(seed.tmdbId, seed.kind);
      budget.tmdbCalls -= 1;
      summary.tmdbCalls += 1;
      listed.push(...hits.map((hit) => ({ ...hit, source: "recs" as const, seed: seed.name, vein: seed.vein })));
    }
    for (const director of pickSeedDirectors(library, portrait)) {
      if (!budgetLeft(budget, deps.now())) break;
      const hits = await deps.directed(director.personId);
      budget.tmdbCalls -= 2;
      summary.tmdbCalls += 2;
      listed.push(...hits.map((hit) => ({ ...hit, source: "director" as const, seed: director.name, vein: director.vein })));
    }
    const kept = prefilterListed(listed, blocked);
    summary.listed += kept.length;
    const meta = await materializeAll(deps, kept, budget, summary);
    const rows = rowsFor(await deps.found(userId, [...meta.keys()]), meta);
    await deps.write(userId, rows);
    summary.written += rows.length;
  }
  if (summary.stoppedBy === "done" && !budgetLeft(budget, deps.now())) summary.stoppedBy = stopReason(budget, deps.now());
  return summary;
};
