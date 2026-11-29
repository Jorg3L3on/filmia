import { eq, inArray, sql } from "drizzle-orm";
import { catalog, catalogTone, db, paraTiPool } from "@/db";
import { anthropic, classifyAnthropicError, hasAnthropicKey, pauseAi, readAiGate, readAiSwitch, readJobLimit, readAppSettings, writeAppSetting } from "@/lib/ai/store";
import { LEGACY_AI_SETTING } from "@/lib/ai/switch";
import { recordApiCall } from "@/lib/api-usage";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { parseStoredKeywords } from "@/lib/tonight-store";
import {
  TONE_READER_SETTING,
  resolveReaderSetting,
  runAiReaderStep,
  type AiReaderSetting,
  type BatchResult,
} from "@/lib/tone/ai-reader";
import { TONE_MODEL, buildToneRequest, parseToneAnswer, type ToneTitle } from "@/lib/tone/claude";
import { toneInputHash, type ToneProfile } from "@/lib/tone/rules";

/**
 * The tone reader over the real Anthropic API and Postgres (FIL-I62-2). It sends only while the
 * master AI switch (`@/lib/ai/store`) says "on"; otherwise Para ti keeps the free rules reader.
 */

export const readAiSetting = async (): Promise<AiReaderSetting> => {
  const rows = await readAppSettings([TONE_READER_SETTING, LEGACY_AI_SETTING]);
  return resolveReaderSetting(rows.get(TONE_READER_SETTING), rows.get(LEGACY_AI_SETTING));
};

export const writeAiSetting = (setting: AiReaderSetting) => writeAppSetting(TONE_READER_SETTING, setting);

type CatalogBits = {
  id: string;
  kind: "MOVIE" | "SERIES";
  name: string;
  originalName: string | null;
  year: number | null;
  overview: string | null;
  tmdbGenres: unknown;
  tmdbKeywords: unknown;
};

const toTitle = (row: CatalogBits): ToneTitle & { hash: string } => {
  const genres = parseStoredTmdbGenres(row.tmdbGenres);
  const keywords = parseStoredKeywords(row.tmdbKeywords);
  return {
    catalogId: row.id,
    kind: row.kind,
    name: row.name,
    originalName: row.originalName,
    year: row.year,
    overview: row.overview,
    genres: genres.map((genre) => genre.name),
    keywords: keywords.map((keyword) => keyword.name),
    hash: toneInputHash({ genres, keywords }),
  };
};

const CATALOG_BITS = {
  id: catalog.id,
  kind: catalog.kind,
  name: catalog.name,
  originalName: catalog.originalName,
  year: catalog.year,
  overview: catalog.overview,
  tmdbGenres: catalog.tmdbGenres,
  tmdbKeywords: catalog.tmdbKeywords,
} as const;

/** Para ti's titles Claude has not read, or whose genres/keywords changed since it did. */
const toRead = async (limit: number): Promise<ToneTitle[]> => {
  const rows = await db
    .selectDistinctOn([catalog.id], { ...CATALOG_BITS, aiHash: catalogTone.inputHash, source: catalogTone.source })
    .from(paraTiPool)
    .innerJoin(catalog, eq(catalog.id, paraTiPool.catalogId))
    .leftJoin(catalogTone, eq(catalogTone.catalogId, catalog.id));
  return rows
    .map((row) => ({ title: toTitle(row), aiHash: row.source === "ai" ? row.aiHash : null }))
    .filter(({ title, aiHash }) => aiHash !== title.hash)
    .slice(0, limit)
    .map(({ title }) => ({
      catalogId: title.catalogId,
      kind: title.kind,
      name: title.name,
      originalName: title.originalName,
      year: title.year,
      overview: title.overview,
      genres: title.genres,
      keywords: title.keywords,
    }));
};

const saveTones = async (rows: readonly { catalogId: string; tone: ToneProfile }[]) => {
  const current = await db.select(CATALOG_BITS).from(catalog).where(inArray(catalog.id, rows.map((row) => row.catalogId)));
  const hashes = new Map(current.map((row) => [row.id, toTitle(row).hash]));
  const values = rows
    .filter((row) => hashes.has(row.catalogId))
    .map(({ catalogId, tone }) => ({
      catalogId,
      laugh: tone.laugh,
      cry: tone.cry,
      fear: tone.fear,
      adrenaline: tone.adrenaline,
      think: tone.think,
      laughKind: tone.laughKind,
      source: "ai",
      model: TONE_MODEL,
      inputHash: hashes.get(catalogId)!,
      scoredAt: new Date(),
    }));
  for (let start = 0; start < values.length; start += 500) {
    await db
      .insert(catalogTone)
      .values(values.slice(start, start + 500))
      .onConflictDoUpdate({
        target: catalogTone.catalogId,
        set: {
          laugh: sql`excluded."laugh"`,
          cry: sql`excluded."cry"`,
          fear: sql`excluded."fear"`,
          adrenaline: sql`excluded."adrenaline"`,
          think: sql`excluded."think"`,
          laughKind: sql`excluded."laughKind"`,
          source: sql`excluded."source"`,
          model: sql`excluded."model"`,
          inputHash: sql`excluded."inputHash"`,
          scoredAt: sql`excluded."scoredAt"`,
        },
      });
  }
};

const batchResults = async (batchId: string): Promise<BatchResult[]> => {
  const results: BatchResult[] = [];
  for await (const item of await anthropic().messages.batches.results(batchId)) {
    if (item.result.type !== "succeeded") {
      results.push({ catalogId: item.custom_id, ok: false });
      continue;
    }
    const message = item.result.message;
    const text = message.stop_reason === "refusal" ? null : message.content.find((block) => block.type === "text");
    results.push({ catalogId: item.custom_id, ok: true, tone: text && text.type === "text" ? parseToneAnswer(text.text) : null });
  }
  return results;
};

/** One nightly step against the real services (the para-ti cron). */
export const runAiReader = async (now = new Date(), limit?: number) => {
  const limits = await readJobLimit("tone");
  return runAiReaderStep(
    {
      now,
      gate: readAiGate,
      pauseAi,
      readSetting: readAiSetting,
      writeSetting: writeAiSetting,
      batchStatus: async (batchId) =>
        (await anthropic().messages.batches.retrieve(batchId)).processing_status === "ended" ? "ended" : "processing",
      batchResults,
      submitBatch: async (titles) =>
        (await anthropic().messages.batches.create({ requests: titles.map((title) => buildToneRequest(title, limits.maxTokens)) })).id,
      toRead,
      saveTones,
      countCalls: async () => recordApiCall("anthropic", now),
      classify: classifyAnthropicError,
    },
    limit ?? limits.perRun,
  );
};

/** For /admin: the master switch, the reader's batch, how many Para ti titles each reader scores, and whether a key is set. */
export const aiReaderStatus = async () => {
  const [setting, master] = await Promise.all([readAiSetting(), readAiSwitch()]);
  let poolTitles = 0;
  let aiTitles = 0;
  try {
    const [pool] = await db.select({ n: sql<number>`count(distinct ${paraTiPool.catalogId})::int` }).from(paraTiPool);
    const [ai] = await db.select({ n: sql<number>`count(*)::int` }).from(catalogTone).where(eq(catalogTone.source, "ai"));
    poolTitles = pool?.n ?? 0;
    aiTitles = ai?.n ?? 0;
  } catch {
    // Before 0037: nothing read yet.
  }
  return { master, setting, hasKey: hasAnthropicKey(), poolTitles, aiTitles, model: TONE_MODEL };
};

export type AiReaderStatus = Awaited<ReturnType<typeof aiReaderStatus>>;
