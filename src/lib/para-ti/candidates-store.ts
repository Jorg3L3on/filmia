import { DEFAULT_AI_LIMITS, activeSince } from "@/lib/ai/limits";
import { readAiAudience, readJobLimit } from "@/lib/ai/store";
import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { catalog, catalogTone, db, paraTiCandidates, pickEvents, users, userTaste, type TitleKind } from "@/db";
import { loadAffinityLibrary } from "@/lib/affinity-store";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { runBatchJob, type BatchRequest } from "@/lib/gusto/batch-job";
import { jobBase, type AiClient } from "@/lib/gusto/jobs-store";
import { isNeverShown, parseNeverList } from "@/lib/gusto/never-list";
import { PORTRAIT_MOODS, parsePortrait, type Portrait } from "@/lib/gusto/portrait";
import { GUSTO_MODEL, parseJson } from "@/lib/gusto/portrait-request";
import {
  CANDIDATE_TARGET,
  PROPOSALS_PER_REQUEST,
  PROPOSAL_MAX_REQUESTS_PER_RUN,
  TONED_ANTOJOS,
  budgetLeft,
  newBudget,
  nightIndex,
  parseProposals,
  resolveProposal,
  type ListedTitle,
  type TonedAntojo,
} from "@/lib/para-ti/candidates";
import { materializeAll, rowsFor, runCandidateFill, type CandidateRow, type FoundTitle } from "@/lib/para-ti/candidates-run";
import { materializePoolTitle } from "@/lib/para-ti/pool-store";
import { getTmdbPersonFilmography, getTmdbRelated, searchTmdbTitlesEn } from "@/lib/tmdb";
import { LAUGH_KINDS, scoreToneRules, type ToneProfile } from "@/lib/tone/rules";
import { parseStoredKeywords } from "@/lib/tonight-store";

/**
 * Per-person candidates over TMDB and Postgres (FIL-I64-4): the nightly fill (no AI) and Claude's
 * proposals (through the master switch). Nothing here runs while a page renders.
 */


/** Everyone the /admin audience lets in, stalest candidates first (no cap: the time budget decides). */
const candidatePeople = async (now: Date, limit?: number) => {
  const since = activeSince(await readAiAudience(), now);
  const rows = await db
    .select({ id: users.id, last: sql<Date | null>`max(${paraTiCandidates.fetchedAt})` })
    .from(users)
    .leftJoin(paraTiCandidates, eq(paraTiCandidates.userId, users.id))
    .where(since ? gte(users.lastActiveAt, since) : undefined)
    .groupBy(users.id)
    .orderBy(sql`max(${paraTiCandidates.fetchedAt}) asc nulls first`)
    .limit(limit ?? Number.MAX_SAFE_INTEGER);
  return rows.map((row) => row.id);
};

const portraitOf = async (userId: string): Promise<Portrait | null> => {
  const row = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId), columns: { portrait: true, portraitSource: true } });
  return row?.portraitSource === "ai" ? parsePortrait(row.portrait) : null;
};

/** Owned (any library state), dismissed, and confirmed never-list values. */
const blockedFor = async (userId: string) => {
  const [{ rows }, dismissed, taste] = await Promise.all([
    loadAffinityLibrary(userId, new Date()),
    db
      .select({ tmdbId: catalog.tmdbId, kind: catalog.kind })
      .from(pickEvents)
      .innerJoin(catalog, eq(catalog.id, pickEvents.catalogId))
      .where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, "less_like"), isNotNull(pickEvents.catalogId))),
    db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId), columns: { neverList: true } }),
  ]);
  const owned = new Set([...rows, ...dismissed].map((row) => `${row.kind}:${row.tmdbId}`));
  const neverList = parseNeverList(taste?.neverList);
  return (item: ListedTitle) =>
    owned.has(`${item.kind}:${item.tmdbId}`) ||
    isNeverShown(neverList, {
      kind: item.kind,
      originalLanguage: item.originalLanguage,
      genres: item.genreIds.map((id) => ({ id })),
      keywords: [],
    });
};

const toneOf = (row: {
  tmdbGenres: unknown;
  tmdbKeywords: unknown;
  ai: { laugh: number | null; cry: number | null; fear: number | null; adrenaline: number | null; think: number | null; laughKind: string | null; source: string | null } | null;
}): ToneProfile => {
  const ai = row.ai;
  if (ai && ai.source === "ai" && ai.laugh != null && ai.cry != null && ai.fear != null && ai.adrenaline != null && ai.think != null) {
    return {
      laugh: ai.laugh,
      cry: ai.cry,
      fear: ai.fear,
      adrenaline: ai.adrenaline,
      think: ai.think,
      laughKind: (LAUGH_KINDS as readonly string[]).includes(ai.laughKind ?? "") ? (ai.laughKind as ToneProfile["laughKind"]) : null,
      source: "ai",
    };
  }
  return scoreToneRules({ genres: parseStoredTmdbGenres(row.tmdbGenres), keywords: parseStoredKeywords(row.tmdbKeywords) });
};

/** The stored rows a run found, with their tone and whether the never-list hides them. */
const foundTitles = async (userId: string, catalogIds: readonly string[]): Promise<FoundTitle[]> => {
  if (catalogIds.length === 0) return [];
  const [rows, taste] = await Promise.all([
    db
      .select({
        id: catalog.id,
        kind: catalog.kind,
        originalLanguage: catalog.originalLanguage,
        tmdbGenres: catalog.tmdbGenres,
        tmdbKeywords: catalog.tmdbKeywords,
        posterPath: catalog.posterPath,
        ai: {
          laugh: catalogTone.laugh,
          cry: catalogTone.cry,
          fear: catalogTone.fear,
          adrenaline: catalogTone.adrenaline,
          think: catalogTone.think,
          laughKind: catalogTone.laughKind,
          source: catalogTone.source,
        },
      })
      .from(catalog)
      .leftJoin(catalogTone, eq(catalogTone.catalogId, catalog.id))
      .where(inArray(catalog.id, [...catalogIds])),
    db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId), columns: { neverList: true } }),
  ]);
  const neverList = parseNeverList(taste?.neverList);
  return rows
    .filter((row) => row.posterPath)
    .map((row) => ({
      catalogId: row.id,
      kind: row.kind,
      tone: toneOf(row),
      votes: null,
      never: isNeverShown(neverList, {
        kind: row.kind,
        originalLanguage: row.originalLanguage,
        genres: parseStoredTmdbGenres(row.tmdbGenres),
        keywords: parseStoredKeywords(row.tmdbKeywords),
      }),
    }));
};

const writeCandidates = async (userId: string, rows: readonly CandidateRow[], now = new Date()) => {
  for (let start = 0; start < rows.length; start += 500) {
    await db
      .insert(paraTiCandidates)
      .values(rows.slice(start, start + 500).map((row) => ({ userId, ...row, fetchedAt: now })))
      .onConflictDoUpdate({
        target: [paraTiCandidates.userId, paraTiCandidates.catalogId, paraTiCandidates.antojo],
        set: { source: sql`excluded."source"`, vein: sql`excluded."vein"`, seed: sql`excluded."seed"`, fetchedAt: sql`excluded."fetchedAt"` },
      });
  }
};

const listed = (hit: {
  tmdbId: number;
  kind: TitleKind;
  name: string;
  originalName: string | null;
  year: number | null;
  posterPath: string | null;
  voteCount?: number;
  votes?: number;
  genreIds?: readonly number[];
  originalLanguage?: string | null;
}) => ({
  tmdbId: hit.tmdbId,
  kind: hit.kind,
  name: hit.name,
  originalName: hit.originalName,
  year: hit.year,
  posterPath: hit.posterPath,
  voteCount: hit.voteCount ?? hit.votes ?? 0,
  genreIds: hit.genreIds ?? [],
  originalLanguage: hit.originalLanguage ?? null,
});

const materialize = (item: ListedTitle, options: { allowCreate: boolean }) =>
  materializePoolTitle({ ...item, voteAverage: null }, options);

/** The nightly fill from TMDB (no AI). */
export const runCandidateFillJob = (now = new Date(), limit?: number, night = nightIndex(now), deadline?: number) => {
  const budget = newBudget(Date.now());
  if (deadline != null) budget.deadline = Math.min(budget.deadline, deadline);
  return runCandidateFill({
    now: () => Date.now(),
    night,
    people: () => candidatePeople(now, limit),
    library: async (userId) => {
      const { rows, library } = await loadAffinityLibrary(userId, now);
      return library.map((title, index) => ({ title, tmdbId: rows[index]!.tmdbId, kind: rows[index]!.kind }));
    },
    portrait: portraitOf,
    blocked: blockedFor,
    recommendations: async (tmdbId, kind) => (await getTmdbRelated(tmdbId, kind, "recommendations")).map(listed),
    directed: async (personId) =>
      (await getTmdbPersonFilmography(personId, "director")).entries.filter((entry) => !entry.aside).map(listed),
    materialize,
    found: foundTitles,
    write: (userId, rows) => writeCandidates(userId, rows, now),
  }, budget);
};

// ── Claude's proposals ───────────────────────────────────────────────────────────────

const PROPOSAL_SYSTEM = `Eres el buscador de Filmia, una app mexicana de cine y series. Recibes el retrato de gusto de UNA persona (sin datos personales), un ánimo y la lista de lo que ya tiene. Propón ${PROPOSALS_PER_REQUEST} títulos que encajen con lo que ese ánimo significa PARA ESTA PERSONA y que NO estén en su lista. Al menos un tercio deben ser poco conocidos (joyas, cine de otros países si su gusto lo admite, series cortas). Respeta lo que nunca quiere ver. Da el título en inglés o en su idioma original, el año de estreno y el tipo (MOVIE o SERIES). No inventes: si dudas de un título o su año, no lo pongas. Responde solo con el JSON.`;

const PROPOSAL_SCHEMA = {
  type: "object",
  properties: {
    titles: {
      type: "array",
      items: {
        type: "object",
        properties: { title: { type: "string" }, year: { type: "integer" }, kind: { type: "string", enum: ["MOVIE", "SERIES"] } },
        required: ["title", "year", "kind"],
        additionalProperties: false,
      },
    },
  },
  required: ["titles"],
  additionalProperties: false,
} as const;

const MOOD_OF: Record<TonedAntojo, (typeof PORTRAIT_MOODS)[number]> = {
  reir: "reir",
  llorar: "llorar",
  miedo: "miedo",
  adrenalina: "adrenalina",
  pensar: "pensar",
};

export const proposalParams = (
  portrait: Portrait,
  antojo: TonedAntojo,
  owned: readonly string[],
  never: readonly string[],
  maxTokens = DEFAULT_AI_LIMITS.jobs.proposals.maxTokens,
) => ({
  model: GUSTO_MODEL,
  max_tokens: maxTokens,
  // A list from what Claude already knows: no thinking before answering (this model spells «off»
  // as `between_tools`), low effort.
  thinking: { type: "between_tools" as const },
  output_config: { effort: "low" as const, format: { type: "json_schema" as const, schema: PROPOSAL_SCHEMA } },
  system: PROPOSAL_SYSTEM,
  messages: [
    {
      role: "user" as const,
      content: JSON.stringify({
        animo: antojo,
        lectura: portrait.moods[MOOD_OF[antojo]] ?? null,
        vetas: portrait.veins.map((vein) => ({ name: vein.name, description: vein.description, anchors: vein.anchors })),
        nunca: never,
        ya_tiene: owned.slice(0, 600),
      }),
    },
  ],
});

type ProposalItem = { userId: string; antojo: TonedAntojo };

/** People with a Claude portrait whose toned antojos are short of CANDIDATE_TARGET. */
const dueProposals = async (now: Date, perRun = PROPOSAL_MAX_REQUESTS_PER_RUN) => {
  const since = activeSince(await readAiAudience(), now);
  const people = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(userTaste, eq(userTaste.userId, users.id))
    .where(and(since ? gte(users.lastActiveAt, since) : undefined, eq(userTaste.portraitSource, "ai")))
    .orderBy(sql`${users.lastActiveAt} desc nulls last`);
  if (people.length === 0) return [];
  const counts = await db
    .select({ userId: paraTiCandidates.userId, antojo: paraTiCandidates.antojo, n: sql<number>`count(*)::int`, claude: sql<number>`count(*) filter (where ${paraTiCandidates.source} = 'claude')::int` })
    .from(paraTiCandidates)
    .where(inArray(paraTiCandidates.userId, people.map((person) => person.id)))
    .groupBy(paraTiCandidates.userId, paraTiCandidates.antojo);
  const byKey = new Map(counts.map((row) => [`${row.userId}|${row.antojo}`, row]));
  const items: ProposalItem[] = [];
  for (const person of people) {
    for (const antojo of TONED_ANTOJOS) {
      const row = byKey.get(`${person.id}|${antojo}`);
      // Claude is asked once per antojo until the store reaches the target.
      if ((row?.n ?? 0) < CANDIDATE_TARGET && (row?.claude ?? 0) === 0) items.push({ userId: person.id, antojo });
      if (items.length >= perRun) return items;
    }
  }
  return items;
};

type ProposalStats = { asked: number; matched: number; dropped: number };

/** Check each proposal on TMDB (exact title and year, a poster) and store the ones that match. */
export const collectProposals = async (answers: ReadonlyArray<{ key: string; text: string | null }>, now: Date, stats: ProposalStats) => {
  const budget = newBudget(Date.now());
  let written = 0;
  for (const answer of answers) {
    const [userId, antojo] = answer.key.split("|") as [string, TonedAntojo];
    const proposals = parseProposals(parseJson(answer.text));
    stats.asked += proposals.length;
    const blocked = await blockedFor(userId);
    const found: ListedTitle[] = [];
    for (const proposal of proposals) {
      if (!budgetLeft(budget, Date.now())) break;
      budget.tmdbCalls -= 1;
      const hits = await searchTmdbTitlesEn(proposal.title, proposal.kind).catch(() => []);
      const hit = resolveProposal(proposal, hits);
      if (!hit) {
        stats.dropped += 1;
        continue;
      }
      stats.matched += 1;
      const item: ListedTitle = {
        ...listed({ ...hit, name: hit.enName }),
        source: "claude",
        seed: proposal.title,
        vein: null,
        antojo,
      };
      if (!blocked(item)) found.push(item);
    }
    const summary = { materialized: 0, created: 0, tmdbCalls: 0 };
    const meta = await materializeAll({ materialize, now: () => Date.now() }, found, budget, summary);
    const rows = rowsFor(await foundTitles(userId, [...meta.keys()]), meta);
    await writeCandidates(userId, rows, now);
    written += rows.length;
  }
  return written;
};

/** Claude's proposals step: collect last night's batch, send the people × antojos short of titles. */
export const runProposalJob = async (client: AiClient, now = new Date(), sentThisRun?: Set<string>) => {
  const limits = await readJobLimit("proposals");
  const sources = new Map<string, { portrait: Portrait; owned: string[]; never: string[] }>();
  const stats: ProposalStats = { asked: 0, matched: 0, dropped: 0 };
  const summary = await runBatchJob<ProposalItem, ReturnType<typeof proposalParams>>({
    ...jobBase(client, "proposals", now),
    sentThisRun,
    submit: client.submit as (requests: readonly BatchRequest<ReturnType<typeof proposalParams>>[]) => Promise<string>,
    due: async () => {
      const items = await dueProposals(now, limits.perRun);
      for (const { userId } of items) {
        if (sources.has(userId)) continue;
        const [portrait, { library }, taste] = await Promise.all([
          portraitOf(userId),
          loadAffinityLibrary(userId, now),
          db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId), columns: { neverList: true } }),
        ]);
        if (!portrait) continue;
        sources.set(userId, {
          portrait,
          owned: library.map((title) => `${title.name}${title.year ? ` (${title.year})` : ""}`),
          never: parseNeverList(taste?.neverList).filter((entry) => entry.state === "confirmed").map((entry) => `${entry.type}:${entry.value}`),
        });
      }
      return items.filter((item) => sources.has(item.userId));
    },
    request: (item) => {
      const source = sources.get(item.userId)!;
      return { key: `${item.userId}|${item.antojo}`, params: proposalParams(source.portrait, item.antojo, source.owned, source.never, limits.maxTokens) };
    },
    collect: (answers) => collectProposals(answers, now, stats),
  });
  return { ...summary, proposals: stats };
};

/** For /admin and checks: candidates per toned antojo for one person, by source. */
export const candidateCounts = async (userId: string) =>
  db
    .select({ antojo: paraTiCandidates.antojo, source: paraTiCandidates.source, n: sql<number>`count(*)::int` })
    .from(paraTiCandidates)
    .where(eq(paraTiCandidates.userId, userId))
    .groupBy(paraTiCandidates.antojo, paraTiCandidates.source);
