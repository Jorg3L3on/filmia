import { and, count, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { catalog, catalogDna, db } from "@/db";
import { readAppSettings, readJobLimit, writeAppSetting } from "@/lib/ai/store";
import { AGREEMENT_SAMPLE, measureAgreement, type Agreement } from "@/lib/adn/agreement";
import {
  DNA_AGREEMENT_MODEL,
  DNA_MODEL,
  buildDnaParams,
  dnaInputHash,
  needsReading,
  parseDnaAnswer,
  type DnaTitle,
} from "@/lib/adn/reader";
import { DNA_SCHEMA_VERSION, TRAIT_COUNT, type DnaReading } from "@/lib/adn/traits";
import { runBatchJob, type JobSummary } from "@/lib/gusto/batch-job";
import { jobBase, readJobState, type AiClient } from "@/lib/gusto/jobs-store";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { hash32 } from "@/lib/lab/holdout";
import { matchWatchProviderPlatform } from "@/lib/streaming-platforms";
import { parseStoredKeywords, parseStoredPeople } from "@/lib/tonight-store";
import { parseStoredWatchProviders } from "@/lib/watch-providers";

/**
 * FIL-I65-2 · ADN over Postgres. Two nightly Claude batch jobs through the master AI switch and
 * the batch runner of «Tu gusto» (`runBatchJob`): `adn` reads every catalog title with a poster
 * that has no current reading (titles on a supported platform first, then the best known), and
 * `adn-acuerdo` reads a fixed sample of 200 read titles once per schema version with a second
 * model to measure agreement. Requests carry catalog facts only; custom_ids are opaque.
 */

export const ADN_JOB = "adn";
export const ADN_AGREEMENT_JOB = "adn-acuerdo";
export const ADN_AGREEMENT_SETTING = "adn.agreement";

const SOURCE_COLUMNS = {
  id: catalog.id,
  kind: catalog.kind,
  name: catalog.name,
  originalName: catalog.originalName,
  year: catalog.year,
  overview: catalog.overview,
  tmdbGenres: catalog.tmdbGenres,
  tmdbKeywords: catalog.tmdbKeywords,
  tmdbPeople: catalog.tmdbPeople,
} as const;

type SourceRow = {
  id: string;
  kind: "MOVIE" | "SERIES";
  name: string;
  originalName: string | null;
  year: number | null;
  overview: string | null;
  tmdbGenres: unknown;
  tmdbKeywords: unknown;
  tmdbPeople: unknown;
};

/** A catalog row as the reader sees it: facts only. */
export const toDnaTitle = (row: SourceRow): DnaTitle => {
  const people = parseStoredPeople(row.tmdbPeople);
  return {
    catalogId: row.id,
    kind: row.kind,
    name: row.name,
    originalName: row.originalName,
    year: row.year,
    directors: people.filter((person) => person.role === "director" || person.role === "creator").map((person) => person.name),
    genres: parseStoredTmdbGenres(row.tmdbGenres).map((genre) => genre.name),
    keywords: parseStoredKeywords(row.tmdbKeywords).map((keyword) => keyword.name),
    overview: row.overview,
  };
};

const onAnyPlatform = (value: unknown) =>
  (parseStoredWatchProviders(value)?.flatrate ?? []).some((offer) => matchWatchProviderPlatform(offer) != null);

/** Titles with a poster whose reading is missing or out of date: on a platform first, then by votes. */
export const dueDnaTitles = async (limit: number): Promise<DnaTitle[]> => {
  if (limit <= 0) return [];
  const rows = await db
    .select({
      ...SOURCE_COLUMNS,
      votes: catalog.imdbVotes,
      providers: catalog.watchProvidersMx,
      storedHash: catalogDna.inputHash,
      storedVersion: catalogDna.schemaVersion,
    })
    .from(catalog)
    .leftJoin(catalogDna, eq(catalogDna.catalogId, catalog.id))
    .where(isNotNull(catalog.posterPath));
  return rows
    .map((row) => ({ row, title: toDnaTitle(row) }))
    .filter(({ row, title }) =>
      needsReading(row.storedHash != null && row.storedVersion != null ? { inputHash: row.storedHash, schemaVersion: row.storedVersion } : null, dnaInputHash(title)),
    )
    .map(({ row, title }) => ({ title, platform: onAnyPlatform(row.providers) ? 1 : 0, votes: row.votes ?? 0 }))
    .sort((a, b) => b.platform - a.platform || b.votes - a.votes || a.title.catalogId.localeCompare(b.title.catalogId))
    .slice(0, limit)
    .map(({ title }) => title);
};

/** Stores readings keyed by catalog id, stamped with today's input hash of each title. */
export const saveDnaReadings = async (rows: ReadonlyArray<{ catalogId: string; reading: DnaReading }>, model: string) => {
  if (rows.length === 0) return 0;
  const current = await db.select(SOURCE_COLUMNS).from(catalog).where(inArray(catalog.id, rows.map((row) => row.catalogId)));
  const hashes = new Map(current.map((row) => [row.id, dnaInputHash(toDnaTitle(row))]));
  const values = rows
    .filter((row) => hashes.has(row.catalogId) && row.reading.traits.length === TRAIT_COUNT)
    .map(({ catalogId, reading }) => ({
      catalogId,
      traits: reading.traits,
      age: reading.age,
      confidence: reading.confidence,
      model,
      schemaVersion: DNA_SCHEMA_VERSION,
      inputHash: hashes.get(catalogId)!,
      readAt: new Date(),
    }));
  for (let start = 0; start < values.length; start += 500) {
    await db
      .insert(catalogDna)
      .values(values.slice(start, start + 500))
      .onConflictDoUpdate({
        target: catalogDna.catalogId,
        set: {
          traits: sql`excluded."traits"`,
          age: sql`excluded."age"`,
          confidence: sql`excluded."confidence"`,
          model: sql`excluded."model"`,
          schemaVersion: sql`excluded."schemaVersion"`,
          inputHash: sql`excluded."inputHash"`,
          readAt: sql`excluded."readAt"`,
        },
      });
  }
  return values.length;
};

/** One night of the ADN reader: collect last night's batch, send the next one. */
export const runAdnReader = async (client: AiClient, now = new Date(), options: { model?: string } = {}): Promise<JobSummary> => {
  const limits = await readJobLimit("adn");
  const model = options.model ?? DNA_MODEL;
  return runBatchJob<DnaTitle, ReturnType<typeof buildDnaParams>>({
    ...jobBase(client, ADN_JOB, now),
    due: () => dueDnaTitles(limits.perRun),
    request: (title) => ({ key: title.catalogId, params: buildDnaParams(title, model, limits.maxTokens) }),
    submit: (requests) => client.submit(requests),
    collect: async (answers) =>
      saveDnaReadings(
        answers.flatMap(({ key, text }) => {
          const reading = parseDnaAnswer(text);
          return reading ? [{ catalogId: key, reading }] : [];
        }),
        model,
      ),
  });
};

// ── Agreement ────────────────────────────────────────────────────────────────────────

export const readAgreement = async (): Promise<Agreement | null> => {
  const value = (await readAppSettings([ADN_AGREEMENT_SETTING])).get(ADN_AGREEMENT_SETTING);
  return value && typeof value === "object" && "meanR" in value ? (value as Agreement) : null;
};

/** The fixed sample: the read titles with the lowest id hash (the same 200 every time). */
const agreementSample = async () => {
  const rows = await db
    .select({ ...SOURCE_COLUMNS, schemaVersion: catalogDna.schemaVersion })
    .from(catalogDna)
    .innerJoin(catalog, eq(catalog.id, catalogDna.catalogId))
    .where(eq(catalogDna.schemaVersion, DNA_SCHEMA_VERSION));
  return rows
    .sort((a, b) => hash32(`acuerdo:${a.id}`) - hash32(`acuerdo:${b.id}`))
    .slice(0, AGREEMENT_SAMPLE)
    .map(toDnaTitle);
};

/**
 * The agreement check: once per schema version, after at least 200 titles are read, the sample
 * is read again by the second model and the figure stored in AppSetting `adn.agreement`.
 */
export const runAdnAgreement = async (client: AiClient, now = new Date(), options: { model?: string } = {}): Promise<JobSummary> => {
  const model = options.model ?? DNA_AGREEMENT_MODEL;
  return runBatchJob<DnaTitle, ReturnType<typeof buildDnaParams>>({
    ...jobBase(client, ADN_AGREEMENT_JOB, now),
    due: async () => {
      const done = await readAgreement();
      if (done && done.schemaVersion === DNA_SCHEMA_VERSION) return [];
      const sample = await agreementSample();
      return sample.length < AGREEMENT_SAMPLE ? [] : sample;
    },
    request: (title) => ({ key: title.catalogId, params: buildDnaParams(title, model) }),
    submit: (requests) => client.submit(requests),
    collect: async (answers) => {
      const checks = new Map(
        answers.flatMap(({ key, text }) => {
          const reading = parseDnaAnswer(text);
          return reading ? [[key, reading] as const] : [];
        }),
      );
      if (checks.size === 0) return 0;
      const stored = await db
        .select({ catalogId: catalogDna.catalogId, traits: catalogDna.traits, age: catalogDna.age, confidence: catalogDna.confidence })
        .from(catalogDna)
        .where(and(inArray(catalogDna.catalogId, [...checks.keys()]), eq(catalogDna.schemaVersion, DNA_SCHEMA_VERSION)));
      const pairs = stored.map((row) => [{ traits: row.traits, age: row.age, confidence: row.confidence }, checks.get(row.catalogId)!] as const);
      await writeAppSetting(ADN_AGREEMENT_SETTING, measureAgreement(pairs, { at: now.toISOString(), schemaVersion: DNA_SCHEMA_VERSION, model }));
      return pairs.length;
    },
  });
};

// ── /admin ───────────────────────────────────────────────────────────────────────────

/** For /admin: titles read on the current schema, titles with a poster still waiting, the agreement. */
export const adnStatus = async () => {
  const [[read], [total], agreement, job] = await Promise.all([
    db.select({ n: count() }).from(catalogDna).where(eq(catalogDna.schemaVersion, DNA_SCHEMA_VERSION)),
    db.select({ n: count() }).from(catalog).where(isNotNull(catalog.posterPath)),
    readAgreement(),
    readJobState(ADN_JOB),
  ]);
  const readCount = read?.n ?? 0;
  return {
    read: readCount,
    pending: Math.max(0, (total?.n ?? 0) - readCount),
    agreement: agreement && agreement.schemaVersion === DNA_SCHEMA_VERSION ? agreement : null,
    waiting: Boolean(job.batchId),
    lastSentAt: job.lastSentAt,
    model: DNA_MODEL,
  };
};

export type AdnStatus = Awaited<ReturnType<typeof adnStatus>>;
