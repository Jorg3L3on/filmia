/**
 * The one switch for every use of the Claude API (FIL-55). Pure, so its rules are tested without
 * the database; `store.ts` plugs in Postgres and the environment. Every feature that calls
 * Anthropic, at night or while a person waits, asks this gate first and must have a version that
 * works when the answer is not "on".
 */

/** `AppSetting` key of the master switch. */
export const AI_SETTING = "ai";
/** `AppSetting` key the first AI feature used for its own switch; read as a fallback so production keeps its state. */
export const LEGACY_AI_SETTING = "risometro.ai";

export type AiSwitch = {
  /** Jorge's switch in /admin. */
  enabled: boolean;
  /** Set when Anthropic refused for billing or auth; cleared when Jorge turns it on again. */
  pausedReason: string | null;
};

export const DEFAULT_AI_SWITCH: AiSwitch = { enabled: false, pausedReason: null };

export type AiGate = { state: "on" } | { state: "off" } | { state: "paused"; reason: string } | { state: "no-key" };

const pick = (value: unknown): Partial<AiSwitch> => {
  if (!value || typeof value !== "object") return {};
  const row = value as Record<string, unknown>;
  return {
    ...(typeof row.enabled === "boolean" ? { enabled: row.enabled } : {}),
    ...(typeof row.pausedReason === "string" || row.pausedReason === null ? { pausedReason: row.pausedReason } : {}),
  };
};

/** The switch as stored: the new row wins; without one, the old feature row decides; else off. */
export const resolveAiSwitch = (current: unknown, legacy: unknown): AiSwitch => ({
  ...DEFAULT_AI_SWITCH,
  ...pick(current ?? legacy),
});

/** Off beats paused beats a missing key: the first reason Jorge can act on. */
export const aiGate = (setting: AiSwitch, hasKey: boolean): AiGate => {
  if (!setting.enabled) return { state: "off" };
  if (setting.pausedReason) return { state: "paused", reason: setting.pausedReason };
  if (!hasKey) return { state: "no-key" };
  return { state: "on" };
};

/** What the switch becomes when Jorge flips it: turning it on clears a pause (he fixed the key or the credit). */
export const flipAiSwitch = (current: AiSwitch, enabled: boolean): AiSwitch => ({
  enabled,
  pausedReason: enabled ? null : current.pausedReason,
});
