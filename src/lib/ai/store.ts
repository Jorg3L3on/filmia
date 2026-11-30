import Anthropic from "@anthropic-ai/sdk";
import { inArray } from "drizzle-orm";
import { appSetting, db } from "@/db";
import { AI_LIMITS_SETTING, jobLimit, parseAiLimits, type AiAudience, type AiJob, type AiJobLimit, type AiLimits } from "@/lib/ai/limits";
import { AI_SETTING, LEGACY_AI_SETTING, aiGate, resolveAiSwitch, type AiGate, type AiSwitch } from "@/lib/ai/switch";

/**
 * The master AI switch over Postgres and the environment (FIL-55). The key lives only in the
 * environment (`ANTHROPIC_API_KEY`, set by Jorge in Vercel and `.env`). Every Claude call in the
 * app goes through `readAiGate` and uses `anthropic()`.
 */

export const hasAnthropicKey = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

let client: Anthropic | null = null;
/** The shared client. Call it only after the gate said "on". */
export const anthropic = () => (client ??= new Anthropic());

/** Values of several `AppSetting` rows by key; empty before migration 0037 created the table. */
export const readAppSettings = async (keys: readonly string[]): Promise<Map<string, unknown>> => {
  try {
    const rows = await db.select({ key: appSetting.key, value: appSetting.value }).from(appSetting).where(inArray(appSetting.key, [...keys]));
    return new Map(rows.map((row) => [row.key, row.value]));
  } catch {
    return new Map();
  }
};

export const writeAppSetting = async (key: string, value: unknown) => {
  await db
    .insert(appSetting)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSetting.key, set: { value, updatedAt: new Date() } });
};

export const readAiSwitch = async (): Promise<AiSwitch> => {
  const rows = await readAppSettings([AI_SETTING, LEGACY_AI_SETTING]);
  return resolveAiSwitch(rows.get(AI_SETTING), rows.get(LEGACY_AI_SETTING));
};

export const writeAiSwitch = (setting: AiSwitch) => writeAppSetting(AI_SETTING, setting);

/** Jorge's per-job limits from /admin (FIL-56); defaults when the row is missing. */
export const readAiLimits = async (): Promise<AiLimits> => parseAiLimits((await readAppSettings([AI_LIMITS_SETTING])).get(AI_LIMITS_SETTING));

export const writeAiLimits = (limits: AiLimits) => writeAppSetting(AI_LIMITS_SETTING, limits);

/** What one job may use tonight: its limits, or the ceilings when the limits are off. */
export const readJobLimit = async (job: AiJob): Promise<AiJobLimit> => jobLimit(await readAiLimits(), job);

/** Who is analyzed (FIL-58): the portrait minimum and the active window. */
export const readAiAudience = async (): Promise<AiAudience> => (await readAiLimits()).audience;

/** May Filmia call Claude right now? Anything but "on" means: send nothing, use the plain version. */
export const readAiGate = async (): Promise<AiGate> => aiGate(await readAiSwitch(), hasAnthropicKey());

/** Stops every AI use until Jorge turns the switch on again (billing, auth). */
export const pauseAi = async (reason: string) => {
  const current = await readAiSwitch();
  await writeAiSwitch({ ...current, pausedReason: reason });
};

/**
 * Errors only Jorge can fix stop all AI until he turns it on again: a bad or missing key (401),
 * no permission (403), billing (402, or 400 when the credit balance is too low). Rate limits,
 * overload and network errors are left for the next try.
 */
export const classifyAnthropicError = (error: unknown): { stop: true; reason: string } | null => {
  if (error instanceof Anthropic.APIError && error.status != null && [400, 401, 402, 403].includes(error.status)) {
    return { stop: true, reason: `Anthropic ${error.status}: ${error.message.slice(0, 160)}` };
  }
  return null;
};

/** For /admin (FIL-I65-6): the master switch and whether a key is set. */
export const aiStatus = async () => ({ master: await readAiSwitch(), hasKey: hasAnthropicKey() });

export type AiStatus = Awaited<ReturnType<typeof aiStatus>>;
