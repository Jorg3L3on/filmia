import { readAiAudience, readJobLimit } from "@/lib/ai/store";
import { and, count, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { appSetting, catalog, db, lists, listItems, pickEvents, titles, users, userTaste } from "@/db";
import { recordApiCall } from "@/lib/api-usage";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import {
  parseJobState,
  runBatchJob,
  type BatchAnswer,
  type BatchRequest,
  type GateState,
  type JobState,
} from "@/lib/gusto/batch-job";
import { parseCorrections } from "@/lib/gusto/corrections";
import { duePortraits, type PortraitCandidate } from "@/lib/gusto/due";
import { parseNeverList } from "@/lib/gusto/never-list";
import { readPortraitAnswer } from "@/lib/gusto/portrait";
import {
  buildPortraitInput,
  libraryNamesOf,
  parseJson,
  portraitParams,
  type PortraitParams,
  type PortraitSourceRow,
} from "@/lib/gusto/portrait-request";
import { savePortrait } from "@/lib/gusto/store";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { parseStoredPeople } from "@/lib/tonight-store";

/**
 * «Tu gusto»'s Claude jobs over Postgres (FIL-I64-3). The Anthropic side comes in as an `AiClient`
 * (the master switch, Message Batches, pausing), so this file never imports the SDK and the jobs
 * are tested with a fake client. The cron passes the real one (`ai-client.ts`).
 */

export type AiClient = {
  gate: () => Promise<GateState>;
  pauseAi: (reason: string) => Promise<void>;
  classify: (error: unknown) => { stop: true; reason: string } | null;
  batchStatus: (batchId: string) => Promise<"ended" | "processing">;
  batchResults: (batchId: string) => Promise<readonly BatchAnswer[]>;
  submit: (requests: readonly BatchRequest[]) => Promise<string>;
};

/** Each job's batch state lives in one AppSetting row. */
const jobKey = (name: string) => `gusto.${name}`;

export const readJobState = async (name: string): Promise<JobState> => {
  const row = await db.query.appSetting.findFirst({ where: eq(appSetting.key, jobKey(name)) });
  return parseJobState(row?.value);
};

const writeJobState = async (name: string, state: JobState) => {
  const now = new Date();
  await db
    .insert(appSetting)
    .values({ key: jobKey(name), value: state, updatedAt: now })
    .onConflictDoUpdate({ target: appSetting.key, set: { value: state, updatedAt: now } });
};

/** The pieces every job shares: the switch, batches, the state row and the call counter. */
export const jobBase = (client: AiClient, name: string, now: Date) => ({
  name,
  now,
  gate: client.gate,
  pauseAi: client.pauseAi,
  classify: client.classify,
  batchStatus: client.batchStatus,
  batchResults: client.batchResults,
  readState: () => readJobState(name),
  writeState: (state: JobState) => writeJobState(name, state),
  countCalls: async (requests: number) => {
    for (let index = 0; index < requests; index += 1) recordApiCall("anthropic", now);
  },
});

// ── Portrait ─────────────────────────────────────────────────────────────────────────

/** Titles + ratings + taste events: what «changed enough» counts (FIL-I64-3, -6). */
export const SIGNAL_EVENT_KINDS = ["more_like", "less_like", "not_today", "passed"] as const;

export const loadPortraitCandidates = async (): Promise<PortraitCandidate[]> => {
  const [titleRows, eventRows, tasteRows, userRows] = await Promise.all([
    db
      .select({
        userId: titles.userId,
        n: count(),
        rated: sql<number>`count(${titles.rating}) + count(${titles.impliedRating})`,
      })
      .from(titles)
      .groupBy(titles.userId),
    db
      .select({ userId: pickEvents.userId, n: count() })
      .from(pickEvents)
      .where(inArray(pickEvents.kind, [...SIGNAL_EVENT_KINDS]))
      .groupBy(pickEvents.userId),
    db
      .select({ userId: userTaste.userId, source: userTaste.portraitSource, at: userTaste.signalsAtPortrait })
      .from(userTaste),
    db.select({ id: users.id, lastActiveAt: users.lastActiveAt }).from(users),
  ]);
  const events = new Map(eventRows.map((row) => [row.userId, row.n]));
  const taste = new Map(tasteRows.map((row) => [row.userId, row]));
  const active = new Map(userRows.map((row) => [row.id, row.lastActiveAt]));
  return titleRows.map((row) => ({
    userId: row.userId,
    titles: row.n,
    signals: row.n + Number(row.rated) + (events.get(row.userId) ?? 0),
    lastActiveAt: active.get(row.userId) ?? null,
    aiPortrait: taste.get(row.userId)?.source === "ai",
    signalsAtPortrait: taste.get(row.userId)?.at ?? 0,
  }));
};

const directorOf = (people: unknown) => {
  const parsed = parseStoredPeople(people);
  return parsed.find((person) => person.role === "director")?.name ?? parsed.find((person) => person.role === "creator")?.name ?? null;
};

/** One person's history as the portrait reads it, plus what the answer is checked against. */
export const loadPortraitSource = async (userId: string) => {
  const [rows, dismissedRows, listRows, user, taste] = await Promise.all([
    db
      .select({
        name: catalog.name,
        originalName: catalog.originalName,
        year: catalog.year,
        kind: catalog.kind,
        genres: catalog.tmdbGenres,
        people: catalog.tmdbPeople,
        rating: titles.rating,
        impliedRating: titles.impliedRating,
        watchedAt: titles.watchedAt,
        seriesStatus: titles.seriesStatus,
        review: titles.review,
        updatedAt: titles.updatedAt,
      })
      .from(titles)
      .innerJoin(catalog, eq(catalog.id, titles.catalogId))
      .where(eq(titles.userId, userId)),
    db
      .selectDistinct({ name: catalog.name, originalName: catalog.originalName, year: catalog.year, kind: catalog.kind, genres: catalog.tmdbGenres, people: catalog.tmdbPeople })
      .from(pickEvents)
      .innerJoin(catalog, eq(catalog.id, pickEvents.catalogId))
      .where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, "less_like"), isNotNull(pickEvents.catalogId)))
      .limit(200),
    db
      .select({ list: lists.name, title: catalog.name })
      .from(lists)
      .innerJoin(listItems, eq(listItems.listId, lists.id))
      .innerJoin(catalog, eq(catalog.id, listItems.catalogId))
      .where(and(eq(lists.userId, userId), eq(lists.kind, "COLLECTION"), sql`(${lists.slug} is null or ${lists.slug} not in ('watchlist', 'favoritas', 'por-rewatch'))`)),
    db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true } }),
    db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId) }),
  ]);
  const owned = new Set(rows.map((row) => `${row.kind}:${row.name}`));
  const sourceRows: PortraitSourceRow[] = [
    ...rows.map((row) => ({
      name: row.name,
      originalName: row.originalName,
      year: row.year,
      kind: row.kind,
      genres: parseStoredTmdbGenres(row.genres).map((genre) => `${genre.name} (${genre.id})`),
      director: directorOf(row.people),
      rating: row.rating,
      impliedRating: row.impliedRating,
      watched: row.watchedAt != null,
      saved: row.watchedAt == null && row.seriesStatus !== "DROPPED",
      dropped: row.seriesStatus === "DROPPED",
      dismissed: false,
      review: row.review,
      touchedAt: (row.watchedAt ?? row.updatedAt).getTime(),
    })),
    ...dismissedRows
      .filter((row) => !owned.has(`${row.kind}:${row.name}`))
      .map((row) => ({
        name: row.name,
        originalName: row.originalName,
        year: row.year,
        kind: row.kind,
        genres: parseStoredTmdbGenres(row.genres).map((genre) => `${genre.name} (${genre.id})`),
        director: directorOf(row.people),
        rating: null,
        impliedRating: null,
        watched: false,
        saved: false,
        dropped: false,
        dismissed: true,
        review: null,
        touchedAt: 0,
      })),
  ];
  const byList = new Map<string, string[]>();
  for (const row of listRows) byList.set(row.list, [...(byList.get(row.list) ?? []), row.title]);
  const neverList = parseNeverList(taste?.neverList);
  return {
    rows: sourceRows,
    input: buildPortraitInput({
      rows: sourceRows,
      lists: [...byList.entries()].map(([name, names]) => ({ name, titles: names })),
      platforms: parseStoredStreamingPlatforms(user?.streamingPlatforms),
      neverList,
    }),
    neverList,
    corrections: parseCorrections(taste?.corrections),
  };
};

export type PortraitStats = { dropped: { anchors: number; never: number; lines: number }; invalid: number };

/** Read and store collected portraits. An invalid answer leaves the stored portrait as it was. */
export const collectPortraits = async (
  answers: ReadonlyArray<{ key: string; text: string | null }>,
  now: Date,
  stats: PortraitStats = { dropped: { anchors: 0, never: 0, lines: 0 }, invalid: 0 },
) => {
  const candidates = new Map((await loadPortraitCandidates()).map((row) => [row.userId, row]));
  let saved = 0;
  for (const answer of answers) {
    const source = await loadPortraitSource(answer.key);
    const read = readPortraitAnswer(parseJson(answer.text), {
      libraryNames: libraryNamesOf(source.rows.filter((row) => !row.dismissed)),
      corrections: source.corrections,
      neverList: source.neverList,
    });
    if (!read.ok) {
      stats.invalid += 1;
      continue;
    }
    stats.dropped.anchors += read.dropped.anchors;
    stats.dropped.never += read.dropped.never;
    stats.dropped.lines += read.dropped.lines;
    await savePortrait(answer.key, read.portrait, "ai", candidates.get(answer.key)?.signals ?? 0, now);
    saved += 1;
  }
  return saved;
};

/** The portrait step: collect last night's batch, send the people who are due. */
export const runPortraitJob = async (client: AiClient, now = new Date(), limit?: number, sentThisRun?: Set<string>) => {
  const [limits, audience] = await Promise.all([readJobLimit("portraits"), readAiAudience()]);
  // Sources are loaded while picking who is due; `request` only shapes them.
  const sources = new Map<string, Awaited<ReturnType<typeof loadPortraitSource>>>();
  return runBatchJob<string, PortraitParams>({
    ...jobBase(client, "portrait", now),
    sentThisRun,
    submit: client.submit as (requests: readonly BatchRequest<PortraitParams>[]) => Promise<string>,
    due: async () => {
      const ids = duePortraits(await loadPortraitCandidates(), limit ?? limits.perRun, audience.portraitMinTitles).map((person) => person.userId);
      for (const id of ids) sources.set(id, await loadPortraitSource(id));
      return ids;
    },
    request: (userId) => ({ key: userId, params: portraitParams(sources.get(userId)!.input, limits.maxTokens) }),
    collect: (answers) => collectPortraits(answers, now),
  });
};

/** For /admin: people with a Claude portrait and when the job last sent or collected. */
export const portraitStatus = async () => {
  const [state, [row]] = await Promise.all([
    readJobState("portrait"),
    db.select({ n: count() }).from(userTaste).where(eq(userTaste.portraitSource, "ai")),
  ]);
  return { people: row?.n ?? 0, lastSentAt: state.lastSentAt, lastCollectedAt: state.lastCollectedAt, waiting: state.batchId != null };
};

export type PortraitStatus = Awaited<ReturnType<typeof portraitStatus>>;
