import type { ToneProfile } from "@/lib/tone/rules";
import type { ToneTitle } from "@/lib/tone/claude";

/**
 * One nightly step of the AI reader (FIL-I62-2), free of the network and the database so its rules
 * are testable; `ai-store.ts` plugs in Anthropic and Postgres. The step: if Jorge turned it off,
 * or a billing/auth error paused it, or there is no API key, it sends nothing. Otherwise it first
 * collects the batch it sent last night, then sends the next one: titles Claude has not read, or
 * whose data changed, up to a cap. Titles without Claude's reading keep the free rules score.
 */

export const RISOMETRO_SETTING = "risometro.ai";

export type AiReaderSetting = {
  /** Jorge's switch in /admin. */
  enabled: boolean;
  /** Set when Anthropic refused for billing or auth; cleared when Jorge turns it on again. */
  pausedReason: string | null;
  /** The batch sent and not collected yet. */
  batchId: string | null;
  submittedAt: string | null;
  lastCollectedAt: string | null;
};

export const DEFAULT_AI_SETTING: AiReaderSetting = {
  enabled: false,
  pausedReason: null,
  batchId: null,
  submittedAt: null,
  lastCollectedAt: null,
};

export type BatchResult =
  | { catalogId: string; ok: true; tone: ToneProfile | null }
  | { catalogId: string; ok: false };

/** Why Anthropic refused, when it is something only Jorge can fix (key, billing, permissions). */
export type StopError = { stop: true; reason: string };

export type AiReaderDeps = {
  now: Date;
  hasKey: boolean;
  readSetting: () => Promise<AiReaderSetting>;
  writeSetting: (setting: AiReaderSetting) => Promise<void>;
  /** "ended" or still processing. */
  batchStatus: (batchId: string) => Promise<"ended" | "processing">;
  batchResults: (batchId: string) => Promise<readonly BatchResult[]>;
  submitBatch: (titles: readonly ToneTitle[]) => Promise<string>;
  /** Titles to read: no AI row, or the AI row's input hash differs from today's data. */
  toRead: (limit: number) => Promise<readonly ToneTitle[]>;
  saveTones: (rows: readonly { catalogId: string; tone: ToneProfile }[]) => Promise<void>;
  countCalls: (titles: number) => Promise<void>;
  /** Turns an SDK error into a stop (billing, auth) or null (retry another night). */
  classify: (error: unknown) => StopError | null;
};

export type AiReaderSummary = {
  state: "off" | "paused" | "no-key" | "waiting" | "idle" | "sent" | "error";
  collected: number;
  saved: number;
  sent: number;
  reason?: string;
};

/** Titles one night may send (Haiku batch: about $0.05 per 1,000 titles). */
export const AI_TITLES_PER_NIGHT = 2000;

export const runAiReaderStep = async (deps: AiReaderDeps, limit = AI_TITLES_PER_NIGHT): Promise<AiReaderSummary> => {
  const summary: AiReaderSummary = { state: "idle", collected: 0, saved: 0, sent: 0 };
  let setting = await deps.readSetting();
  if (!setting.enabled) return { ...summary, state: "off" };
  if (setting.pausedReason) return { ...summary, state: "paused", reason: setting.pausedReason };
  if (!deps.hasKey) return { ...summary, state: "no-key" };

  const pause = async (reason: string) => {
    setting = { ...setting, pausedReason: reason };
    await deps.writeSetting(setting);
    return { ...summary, state: "paused" as const, reason };
  };

  try {
    if (setting.batchId) {
      if ((await deps.batchStatus(setting.batchId)) !== "ended") return { ...summary, state: "waiting" };
      const results = await deps.batchResults(setting.batchId);
      summary.collected = results.length;
      const rows = results.flatMap((result) => (result.ok && result.tone ? [{ catalogId: result.catalogId, tone: result.tone }] : []));
      if (rows.length > 0) await deps.saveTones(rows);
      summary.saved = rows.length;
      setting = { ...setting, batchId: null, submittedAt: null, lastCollectedAt: deps.now.toISOString() };
      await deps.writeSetting(setting);
    }

    const titles = await deps.toRead(limit);
    if (titles.length === 0) return summary;
    const batchId = await deps.submitBatch(titles);
    await deps.countCalls(titles.length);
    setting = { ...setting, batchId, submittedAt: deps.now.toISOString() };
    await deps.writeSetting(setting);
    return { ...summary, state: "sent", sent: titles.length };
  } catch (error) {
    const stop = deps.classify(error);
    if (stop) return pause(stop.reason);
    return { ...summary, state: "error", reason: error instanceof Error ? error.message.slice(0, 200) : "error" };
  }
};
