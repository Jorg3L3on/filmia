/**
 * Jorge's limits for each nightly Claude job (FIL-56), set in /admin instead of in code. Pure, so
 * its rules are tested without the database; `store.ts` reads and writes the `AppSetting` row.
 *
 * Each job has two numbers: `maxTokens` (the most one answer may use, thinking included; Claude is
 * billed only for what it writes, so a higher number only avoids cut-off answers) and `perRun`
 * (how many requests one night may send). With `limited` off, the jobs ignore both and use the
 * model ceilings below.
 */

/** `AppSetting` key of the limits. */
export const AI_LIMITS_SETTING = "ai.limits";

export const AI_JOBS = ["portraits", "proposals", "deals", "tone"] as const;
export type AiJob = (typeof AI_JOBS)[number];

export type AiJobLimit = { maxTokens: number; perRun: number };

export type AiLimits = { limited: boolean; jobs: Record<AiJob, AiJobLimit> };

/** Labels for /admin. */
export const AI_JOB_LABEL: Record<AiJob, { name: string; unit: string }> = {
  portraits: { name: "Tu gusto · retratos", unit: "personas" },
  proposals: { name: "Para ti · sugerencias", unit: "pedidos" },
  deals: { name: "Para ti · orden del mazo", unit: "pedidos" },
  tone: { name: "Lector de tono", unit: "títulos" },
};

/**
 * Today's values. Portraits went from 4,000 to 16,000 tokens after the first production night cut
 * the portrait of a 584-title library short (2026-11-29).
 */
export const DEFAULT_AI_LIMITS: AiLimits = {
  limited: true,
  jobs: {
    portraits: { maxTokens: 16000, perRun: 10 },
    proposals: { maxTokens: 6000, perRun: 25 },
    deals: { maxTokens: 16000, perRun: 40 },
    tone: { maxTokens: 300, perRun: 2000 },
  },
};

/** The most a batch answer may use without streaming (Sonnet 5.5 and Haiku 5.5 allow 128K). */
export const MAX_TOKENS_CEILING = 64000;
/** The Message Batches API takes at most 100,000 requests per batch. */
export const PER_RUN_CEILING = 100000;

const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
};

const parseJob = (value: unknown, fallback: AiJobLimit): AiJobLimit => {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    maxTokens: clampInt(row.maxTokens, 100, MAX_TOKENS_CEILING, fallback.maxTokens),
    perRun: clampInt(row.perRun, 0, PER_RUN_CEILING, fallback.perRun),
  };
};

/** The stored row, with every missing or broken value replaced by its default and clamped. */
export const parseAiLimits = (value: unknown): AiLimits => {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const jobs = row.jobs && typeof row.jobs === "object" ? (row.jobs as Record<string, unknown>) : {};
  return {
    limited: typeof row.limited === "boolean" ? row.limited : DEFAULT_AI_LIMITS.limited,
    jobs: Object.fromEntries(AI_JOBS.map((job) => [job, parseJob(jobs[job], DEFAULT_AI_LIMITS.jobs[job])])) as Record<AiJob, AiJobLimit>,
  };
};

/** What one job uses tonight: its numbers, or the ceilings when the limits are off. */
export const jobLimit = (limits: AiLimits, job: AiJob): AiJobLimit =>
  limits.limited ? limits.jobs[job] : { maxTokens: MAX_TOKENS_CEILING, perRun: PER_RUN_CEILING };

/** The /admin form as limits: `limited` is the checkbox, `<job>.maxTokens` / `<job>.perRun` the numbers. */
export const limitsFromForm = (form: { get: (name: string) => unknown }, current: AiLimits): AiLimits =>
  parseAiLimits({
    limited: form.get("limited") === "on",
    jobs: Object.fromEntries(
      AI_JOBS.map((job) => [
        job,
        { maxTokens: form.get(`${job}.maxTokens`) ?? current.jobs[job].maxTokens, perRun: form.get(`${job}.perRun`) ?? current.jobs[job].perRun },
      ]),
    ),
  });
