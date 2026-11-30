import { createHash } from "node:crypto";
import { AGE_MAX, DNA_SCHEMA_VERSION, TRAITS, TRAIT_COUNT, type DnaReading } from "@/lib/adn/traits";

/**
 * FIL-I65-2 · the ADN reader: what Claude is asked about one catalog title and how its answer is
 * read. Pure, so it is tested without the network. Only catalog facts travel (title, original
 * title, year, director, genres, keywords, synopsis): never a person, a library or an account.
 */

/** Jorge's choice for reading titles: the cheapest current model. */
export const DNA_MODEL = "claude-haiku-5-5";
/** The second reading that measures agreement on a fixed sample. */
export const DNA_AGREEMENT_MODEL = "claude-sonnet-5-5";
/** Answer budget per title: about twenty small integers. */
export const DNA_MAX_TOKENS = 400;

export type DnaTitle = {
  catalogId: string;
  kind: "MOVIE" | "SERIES";
  name: string;
  originalName: string | null;
  year: number | null;
  directors: readonly string[];
  genres: readonly string[];
  keywords: readonly string[];
  overview: string | null;
};

const KEYWORDS = 15;
const OVERVIEW_CHARS = 600;

/** What the reading depends on: a change here (or in the schema version) queues a new reading. */
export const dnaInputHash = (title: DnaTitle) =>
  createHash("sha1")
    .update(
      JSON.stringify([
        title.kind,
        title.name,
        title.originalName ?? "",
        title.year ?? 0,
        [...title.directors].sort(),
        title.genres,
        title.keywords.slice(0, KEYWORDS),
        (title.overview ?? "").slice(0, OVERVIEW_CHARS),
      ]),
    )
    .digest("hex")
    .slice(0, 16);

const traitLines = TRAITS.map(
  (trait) => `- ${trait.key}: ${trait.definition} (${trait.anchors.map(([film, score]) => `${film} ${score}`).join(", ")})`,
).join("\n");

export const DNA_SYSTEM = `You read films and TV series for a Mexican movie app. For the title given, score each trait from 0 to 100 by how strongly the title HAS it, judged from what you know about the title itself (the data given is a hint, genre labels are not the answer). Use the anchors to keep scores comparable:
${traitLines}
Also give:
- age: the youngest age in years (0 to ${AGE_MAX}) the title suits.
- conf: how well you know this title, 0 (never heard of it, guessing from the data) to 100 (know it well).
Answer only with the JSON.`;

/** Structured output keeps the answer valid JSON; ranges are checked when read. */
export const DNA_SCHEMA = {
  type: "object",
  properties: {
    ...Object.fromEntries(TRAITS.map((trait) => [trait.key, { type: "integer" }])),
    age: { type: "integer" },
    conf: { type: "integer" },
  },
  required: [...TRAITS.map((trait) => trait.key), "age", "conf"],
  additionalProperties: false,
} as const;

/** The user message: catalog facts only. */
export const describeTitle = (title: DnaTitle) =>
  [
    `${title.kind === "SERIES" ? "TV series" : "Film"}: ${title.name}${title.originalName && title.originalName !== title.name ? ` (${title.originalName})` : ""}${title.year ? `, ${title.year}` : ""}`,
    title.directors.length > 0 ? `${title.kind === "SERIES" ? "Created by" : "Directed by"}: ${title.directors.join(", ")}` : null,
    title.genres.length > 0 ? `Genres: ${title.genres.join(", ")}` : null,
    title.keywords.length > 0 ? `Keywords: ${title.keywords.slice(0, KEYWORDS).join(", ")}` : null,
    title.overview ? `Synopsis: ${title.overview.slice(0, OVERVIEW_CHARS)}` : null,
  ]
    .filter(Boolean)
    .join("\n");

/**
 * Thinking off for a short judgment. Haiku 5.5 takes `disabled` (at effort high or below); Sonnet
 * 5.5 rejects it with a 400 and turns thinking off with `between_tools` instead (no other field).
 */
export const thinkingOff = (model: string) =>
  model.startsWith("claude-sonnet-5-5") ? ({ type: "between_tools" } as const) : ({ type: "disabled" } as const);

/** The Messages API params of one title's request (the batch job wraps it with an opaque custom_id). */
export const buildDnaParams = (title: DnaTitle, model = DNA_MODEL, maxTokens = DNA_MAX_TOKENS) => ({
  model,
  max_tokens: Math.max(DNA_MAX_TOKENS, maxTokens),
  thinking: thinkingOff(model),
  output_config: { effort: "low" as const, format: { type: "json_schema" as const, schema: { ...DNA_SCHEMA } } },
  system: DNA_SYSTEM,
  messages: [{ role: "user" as const, content: describeTitle(title) }],
});

export type DnaParams = ReturnType<typeof buildDnaParams>;

const inRange = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;

/**
 * Claude's answer as a reading, or null when it is not usable: not JSON, a trait missing, or any
 * value outside its range. Never clamped: a broken answer is read again another night.
 */
export const parseDnaAnswer = (text: string | null): DnaReading | null => {
  if (!text) return null;
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    data = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const traits = TRAITS.map((trait) => data[trait.key]);
  if (traits.length !== TRAIT_COUNT || !traits.every((value) => inRange(value, 100))) return null;
  if (!inRange(data.age, AGE_MAX) || !inRange(data.conf, 100)) return null;
  return { traits: traits as number[], age: data.age, confidence: data.conf };
};

/** Whether a stored reading must be read again. */
export const needsReading = (stored: { inputHash: string; schemaVersion: number } | null, hash: string) =>
  !stored || stored.schemaVersion !== DNA_SCHEMA_VERSION || stored.inputHash !== hash;
