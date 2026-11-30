import { DIALS, type Side, type Step } from "@/lib/sesion/engine";

/**
 * FIL-I65-4 · the typed request («algo corto y raro, de los 90»): Claude Haiku turns the person's
 * words into answers on the session's dials and hard limits (runtime, years). Only the typed text
 * and the dial list travel: nothing from the person's library or account. The ranking stays
 * arithmetic in the browser; with the AI switch off the field is hidden and this refuses.
 */

export const TYPED_MODEL = "claude-haiku-5-5";
export const TYPED_MAX_CHARS = 200;

export type TypedAnswer = { dial: string; side: Side };
export type TypedReading = { answers: TypedAnswer[]; maxRuntime?: number; yearFrom?: number; yearTo?: number };

const dialLines = DIALS.map((dial) => `- ${dial.key}: low = «${dial.sides[0]}», high = «${dial.sides[1]}»`).join("\n");

const SYSTEM = `A person is choosing a film or series to watch tonight in a Mexican app and typed what they want. Turn their words into:
- answers: for each dial their words clearly lean on, "high" or "low" (leave out dials they did not mention or imply):
${dialLines}
- maxRuntime: the most minutes they want, only when they say it (e.g. "algo corto" = 100, "menos de hora y media" = 90).
- yearFrom / yearTo: only when they name an era ("de los 90" = 1990 to 1999, "reciente" = high on year instead).
Answer only with the JSON. Never invent preferences they did not express.`;

export const TYPED_SCHEMA = {
  type: "object",
  properties: {
    answers: {
      type: "array",
      items: {
        type: "object",
        properties: { dial: { type: "string", enum: DIALS.map((dial) => dial.key) }, side: { type: "string", enum: ["high", "low"] } },
        required: ["dial", "side"],
        additionalProperties: false,
      },
    },
    maxRuntime: { type: "integer" },
    yearFrom: { type: "integer" },
    yearTo: { type: "integer" },
  },
  required: ["answers"],
  additionalProperties: false,
} as const;

/** The request: the typed words (trimmed, capped) and the dial list, nothing else. */
export const buildTypedParams = (text: string) => ({
  model: TYPED_MODEL,
  max_tokens: 400,
  thinking: { type: "disabled" as const },
  output_config: { effort: "low" as const, format: { type: "json_schema" as const, schema: { ...TYPED_SCHEMA } } },
  system: SYSTEM,
  messages: [{ role: "user" as const, content: text.trim().slice(0, TYPED_MAX_CHARS) }],
});

const KNOWN = new Set(DIALS.map((dial) => dial.key));
const year = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 1900 && value <= 2100 ? value : undefined);

/** Claude's answer, checked: unknown dials and repeated ones dropped, limits kept only when sane. */
export const parseTypedAnswer = (text: string | null): TypedReading | null => {
  if (!text) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || !Array.isArray(data.answers)) return null;
  const seen = new Set<string>();
  const answers = data.answers.flatMap((item): TypedAnswer[] => {
    const record = item as Record<string, unknown>;
    if (!record || typeof record.dial !== "string" || !KNOWN.has(record.dial) || seen.has(record.dial)) return [];
    if (record.side !== "high" && record.side !== "low") return [];
    seen.add(record.dial);
    return [{ dial: record.dial, side: record.side }];
  });
  const reading: TypedReading = { answers };
  if (typeof data.maxRuntime === "number" && Number.isInteger(data.maxRuntime) && data.maxRuntime >= 30 && data.maxRuntime <= 400) {
    reading.maxRuntime = data.maxRuntime;
  }
  const from = year(data.yearFrom);
  const to = year(data.yearTo);
  if (from != null && (to == null || from <= to)) reading.yearFrom = from;
  if (to != null && (from == null || from <= to)) reading.yearTo = to;
  return reading;
};

/** What a reading does to a session: one hard limit (when any) and one answer per dial, split at the given medians. */
export const typedSteps = (reading: TypedReading, splitOf: (dial: string) => number): Step[] => [
  ...(reading.maxRuntime != null || reading.yearFrom != null || reading.yearTo != null
    ? [{ kind: "limit" as const, maxRuntime: reading.maxRuntime, yearFrom: reading.yearFrom, yearTo: reading.yearTo }]
    : []),
  ...reading.answers.map((answer) => ({ kind: "answer" as const, dial: answer.dial, split: splitOf(answer.dial), side: answer.side })),
];

export type TypedDeps = {
  gate: () => Promise<{ state: string }>;
  ask: (params: ReturnType<typeof buildTypedParams>) => Promise<string | null>;
  countCall: () => void;
};

export type TypedResult = { ok: true; reading: TypedReading } | { ok: false; error: string };

/** Reads one typed request through the AI switch. */
export const readTypedRequest = async (text: unknown, deps: TypedDeps): Promise<TypedResult> => {
  if (typeof text !== "string" || text.trim().length < 2) return { ok: false, error: "Escribe qué se te antoja." };
  if ((await deps.gate()).state !== "on") return { ok: false, error: "Esta función no está disponible ahora." };
  deps.countCall();
  const reading = parseTypedAnswer(await deps.ask(buildTypedParams(text)));
  return reading && (reading.answers.length > 0 || reading.maxRuntime != null || reading.yearFrom != null || reading.yearTo != null)
    ? { ok: true, reading }
    : { ok: false, error: "No entendí eso. Prueba con otras palabras o responde las preguntas." };
};
