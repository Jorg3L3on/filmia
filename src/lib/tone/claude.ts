import type Anthropic from "@anthropic-ai/sdk";
import { LAUGH_KINDS, TONE_AXES, type LaughKind, type ToneProfile } from "@/lib/tone/rules";

/**
 * The AI tone reader (FIL-I62-2): what Claude is asked about one title and how its answer is
 * read. Pure, so it is tested without the network; `ai-store.ts` sends it through the Message
 * Batches API (half price, results within a day) from the nightly job. Never on a page load.
 */

/** Jorge's choice (2026-11-28): the cheapest current model is plenty to judge how a title feels. */
export const TONE_MODEL = "claude-haiku-5-5";

export type ToneTitle = {
  catalogId: string;
  kind: "MOVIE" | "SERIES";
  name: string;
  originalName: string | null;
  year: number | null;
  overview: string | null;
  genres: readonly string[];
  keywords: readonly string[];
};

const SYSTEM = `You rate how a film or TV series FEELS to watch for a typical adult viewer, for a Mexican movie app.
Score each mood from 0 to 100 by how strongly the title delivers it, not by its genre labels:
- laugh: how much it actually makes people laugh out loud. A drama, satire of power or thriller that is merely "listed as comedy" scores low (Succession ≈ 15, Parasite ≈ 20); pure laugh-out-loud comedies score high (Airplane! ≈ 95, Superbad ≈ 90, a family animated comedy ≈ 75).
- cry: how likely it moves people to tears.
- fear: how scary it is (horror ≈ 80-95; a horror parody ≈ 20).
- adrenaline: pulse-racing action, chases, tension.
- think: how much it makes people reflect afterwards.
laughKind: the main kind of laugh when laugh >= 40 (absurda, ingeniosa, tierna, negra, satira, familiar), else "none".
Use what you know about the title; the data given is a hint. Answer only with the JSON.`;

/** The answer's shape (structured output keeps it valid JSON). Ranges are clamped when read. */
export const TONE_SCHEMA = {
  type: "object",
  properties: {
    laugh: { type: "integer" },
    cry: { type: "integer" },
    fear: { type: "integer" },
    adrenaline: { type: "integer" },
    think: { type: "integer" },
    laughKind: { type: "string", enum: [...LAUGH_KINDS, "none"] },
  },
  required: ["laugh", "cry", "fear", "adrenaline", "think", "laughKind"],
  additionalProperties: false,
} as const;

const describe = (title: ToneTitle) =>
  [
    `${title.kind === "SERIES" ? "TV series" : "Film"}: ${title.name}${title.originalName && title.originalName !== title.name ? ` (${title.originalName})` : ""}${title.year ? `, ${title.year}` : ""}`,
    title.genres.length > 0 ? `Genres (in TMDB order): ${title.genres.join(", ")}` : null,
    title.keywords.length > 0 ? `Keywords: ${title.keywords.slice(0, 25).join(", ")}` : null,
    title.overview ? `Synopsis: ${title.overview.slice(0, 700)}` : null,
  ]
    .filter(Boolean)
    .join("\n");

/** One batch request per title; `custom_id` is the catalog id, so results come back keyed by title. */
/** Default answer budget; /admin can change it (FIL-56). */
export const TONE_MAX_TOKENS = 300;

export const buildToneRequest = (title: ToneTitle, maxTokens = TONE_MAX_TOKENS): Anthropic.Messages.Batches.BatchCreateParams.Request => ({
  custom_id: title.catalogId,
  params: {
    model: TONE_MODEL,
    max_tokens: maxTokens,
    // A small, routine judgment: lowest effort, no extended thinking (allowed at this effort).
    thinking: { type: "disabled" },
    output_config: { effort: "low", format: { type: "json_schema", schema: { ...TONE_SCHEMA } } },
    system: SYSTEM,
    messages: [{ role: "user", content: describe(title) }],
  },
});

const score = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : null;

/** Claude's answer as a tone profile, or null when it is not usable (the title keeps its rules score). */
export const parseToneAnswer = (text: string): ToneProfile | null => {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  const values = TONE_AXES.map((axis) => score(data[axis]));
  if (values.some((value) => value == null)) return null;
  const [laugh, cry, fear, adrenaline, think] = values as number[];
  const kind = data.laughKind;
  return {
    laugh,
    cry,
    fear,
    adrenaline,
    think,
    laughKind: (LAUGH_KINDS as readonly unknown[]).includes(kind) ? (kind as LaughKind) : null,
    source: "ai",
  };
};
