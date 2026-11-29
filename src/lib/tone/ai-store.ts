import Anthropic from "@anthropic-ai/sdk";
import { eq, inArray, sql } from "drizzle-orm";
import { appSetting, catalog, catalogTone, db, paraTiPool } from "@/db";
import { recordApiCall } from "@/lib/api-usage";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { parseStoredKeywords } from "@/lib/tonight-store";
import {
  DEFAULT_AI_SETTING,
  RISOMETRO_SETTING,
  runAiReaderStep,
  type AiReaderSetting,
  type BatchResult,
  type StopError,
} from "@/lib/tone/ai-reader";
import { TONE_MODEL, buildToneRequest, parseToneAnswer, type ToneTitle } from "@/lib/tone/claude";
import { toneInputHash, type ToneProfile } from "@/lib/tone/rules";

/**
 * The AI reader over the real Anthropic API and Postgres (FIL-I62-2). The key lives only in the
 * environment (`ANTHROPIC_API_KEY`, set by Jorge in Vercel and `.env`); with no key, the switch
 * off or a billing/auth pause, nothing is sent and Para ti keeps the free rules reader.
 */

const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

export const readAiSetting = async (): Promise<AiReaderSetting> => {
  try {
    const [row] = await db.select({ value: appSetting.value }).from(appSetting).where(eq(appSetting.key, RISOMETRO_SETTING));
    return { ...DEFAULT_AI_SETTING, ...((row?.value as Partial<AiReaderSetting> | undefined) ?? {}) };
  } catch {
    // Before migration 0037 the table does not exist: the reader is simply off.
    return DEFAULT_AI_SETTING;
  }
};

export const writeAiSetting = async (setting: AiReaderSetting) => {
  await db
    .insert(appSetting)
    .values({ key: RISOMETRO_SETTING, value: setting, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSetting.key, set: { value: setting, updatedAt: new Date() } });
};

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

/**
 * Errors only Jorge can fix stop the reader until he turns it on again: a bad or missing key (401),
 * no permission (403), billing (402, or 400 when the credit balance is too low). Rate limits,
 * overload and network errors are left for the next night.
 */
export const classifyAnthropicError = (error: unknown): StopError | null => {
  if (error instanceof Anthropic.APIError && error.status != null && [400, 401, 402, 403].includes(error.status)) {
    return { stop: true, reason: `Anthropic ${error.status}: ${error.message.slice(0, 160)}` };
  }
  return null;
};

/** One nightly step against the real services (the para-ti cron). */
export const runAiReader = (now = new Date(), limit?: number) =>
  runAiReaderStep(
    {
      now,
      hasKey: hasKey(),
      readSetting: readAiSetting,
      writeSetting: writeAiSetting,
      batchStatus: async (batchId) =>
        (await anthropic().messages.batches.retrieve(batchId)).processing_status === "ended" ? "ended" : "processing",
      batchResults,
      submitBatch: async (titles) => (await anthropic().messages.batches.create({ requests: titles.map(buildToneRequest) })).id,
      toRead,
      saveTones,
      countCalls: async () => recordApiCall("anthropic", now),
      classify: classifyAnthropicError,
    },
    limit,
  );

/** For /admin: how many Para ti titles each reader scores, and whether a key is set. */
export const aiReaderStatus = async () => {
  const setting = await readAiSetting();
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
  return { setting, hasKey: hasKey(), poolTitles, aiTitles, model: TONE_MODEL };
};

export type AiReaderStatus = Awaited<ReturnType<typeof aiReaderStatus>>;
