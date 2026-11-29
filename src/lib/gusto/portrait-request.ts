import type { NeverEntry } from "@/lib/gusto/never-list";
import { PORTRAIT_MOODS } from "@/lib/gusto/portrait";

/**
 * What Claude is sent to write one person's taste portrait (FIL-I64-3), pure. Titles, years, the
 * person's signals, list names, reviews and platforms; never a name, email, user id or activity
 * date. Game answers are marked as such (`game:liked`), never passed off as stars.
 */

/** One model for the portrait and the deal: it reads a whole history and writes Spanish. */
export const GUSTO_MODEL = "claude-sonnet-5-5";
/** Default answer budget; /admin can change it (FIL-56). */
export const PORTRAIT_MAX_TOKENS = 16000;
/** Titles per request: rated and saved first, then the most recent. */
export const PORTRAIT_MAX_TITLES = 800;
const REVIEW_CHARS = 300;
const REVIEWS_MAX = 60;
const LISTS_MAX = 30;
const LIST_TITLES_MAX = 40;

export type PortraitSourceRow = {
  name: string;
  originalName: string | null;
  year: number | null;
  kind: "MOVIE" | "SERIES";
  genres: readonly string[];
  director: string | null;
  /** Stars the person gave, 1–10. */
  rating: number | null;
  /** A ¿Las viste? answer (8 «me gustó», 10 «me encantó», 4 «no tanto»). */
  impliedRating: number | null;
  watched: boolean;
  saved: boolean;
  dropped: boolean;
  dismissed: boolean;
  review: string | null;
  /** For ordering only (most recent first); never sent. */
  touchedAt: number;
};

export type PortraitInput = {
  titles: Array<{
    name: string;
    originalName?: string;
    year: number | null;
    kind: "pelicula" | "serie";
    genres: readonly string[];
    director?: string;
    signal: string;
  }>;
  lists: Array<{ name: string; titles: string[] }>;
  reviews: Array<{ title: string; text: string }>;
  platforms: string[];
  never: Array<{ type: string; value: string; state: string }>;
};

/** The signal word for one title, strongest first. */
export const signalOf = (row: PortraitSourceRow): string => {
  if (row.dropped) return "dropped";
  if (row.dismissed) return "dismissed";
  if (row.rating != null) return `stars:${Math.max(1, Math.min(10, Math.round(row.rating)))}`;
  if (row.impliedRating != null) {
    return `game:${row.impliedRating >= 10 ? "loved" : row.impliedRating >= 7 ? "liked" : "meh"}`;
  }
  if (row.watched) return "watched";
  if (row.saved) return "saved";
  return "watched";
};

const priority = (row: PortraitSourceRow) =>
  row.rating != null || row.impliedRating != null ? 0 : row.saved ? 1 : row.dropped || row.dismissed ? 2 : 3;

export const buildPortraitInput = (input: {
  rows: readonly PortraitSourceRow[];
  lists: ReadonlyArray<{ name: string; titles: readonly string[] }>;
  platforms: readonly string[];
  neverList: readonly NeverEntry[];
}): PortraitInput => {
  const ordered = [...input.rows].sort((a, b) => priority(a) - priority(b) || b.touchedAt - a.touchedAt);
  const kept = ordered.slice(0, PORTRAIT_MAX_TITLES);
  return {
    titles: kept.map((row) => ({
      name: row.name,
      ...(row.originalName && row.originalName !== row.name ? { originalName: row.originalName } : {}),
      year: row.year,
      kind: row.kind === "SERIES" ? "serie" : "pelicula",
      genres: row.genres.slice(0, 4),
      ...(row.director ? { director: row.director } : {}),
      signal: signalOf(row),
    })),
    lists: input.lists
      .filter((list) => list.titles.length > 0)
      .slice(0, LISTS_MAX)
      .map((list) => ({ name: list.name.slice(0, 60), titles: list.titles.slice(0, LIST_TITLES_MAX) })),
    reviews: kept
      .filter((row) => row.review && row.review.trim())
      .slice(0, REVIEWS_MAX)
      .map((row) => ({ title: row.name, text: row.review!.trim().slice(0, REVIEW_CHARS) })),
    platforms: [...input.platforms],
    never: input.neverList.map((entry) => ({ type: entry.type, value: entry.value, state: entry.state })),
  };
};

/** Every name a portrait may cite as an anchor: the library's titles, Spanish and original. */
export const libraryNamesOf = (rows: readonly PortraitSourceRow[]) =>
  rows.flatMap((row) => (row.originalName && row.originalName !== row.name ? [row.name, row.originalName] : [row.name]));

const SYSTEM = `Eres el lector de gusto de Filmia, una app mexicana de cine y series. Recibes el historial de UNA persona (sin datos personales) y escribes su retrato de gusto en español de México, en segunda persona.
Señales por título: stars:N = calificó con N de 10 (lo más fuerte); game:loved/liked/meh = respondió en un juego si le gustó (más débil que estrellas, a menudo películas de la infancia); watched = la vio sin calificar (casi no dice nada); saved = la guardó para ver (intención); dropped = abandonó la serie; dismissed = pidió no verla.
Escribe:
- veins: 5 a 8 vetas de su gusto. name (≤40 caracteres, concreto, nada genérico como «Drama»), description (≤140), anchors: 2 a 5 títulos EXACTAMENTE como aparecen en su historial, features (genres: ids de TMDB, directors, decades como 1990, tone: laugh|cry|fear|adrenaline|think si aplica). Con un historial corto (menos de 10 títulos) escribe menos vetas, al menos una, con uno o más de sus títulos cada una; un título puede anclar varias vetas.
- moods: para reir, llorar, miedo, adrenalina y pensar: reading (≤140, qué significa ese ánimo PARA ESTA PERSONA), prefer y avoid como pistas: "genre:<id TMDB>", "laugh:<absurda|ingeniosa|tierna|negra|satira|familiar>", "anim", "kind:SERIES", "kind:MOVIE", "lang:<iso 639-1>".
- never: lo que casi nunca ve y probablemente no quiere ver, con evidence (≤120). type: kind (SERIES|MOVIE), lang (iso 639-1), genre (id TMDB como texto), animation-family (value "1"), group (value "superheroes"). No repitas lo que ya está en su lista «never» ni lo rechazado.
- explore: territorios que guarda mucho y ve poco: name, evidence, features.genres.
No inventes títulos. No uses la palabra IA. Responde solo con el JSON.`;

const STRING = { type: "string" } as const;
const STRINGS = { type: "array", items: STRING } as const;
const INTS = { type: "array", items: { type: "integer" } } as const;
const MOOD = {
  type: "object",
  properties: { reading: STRING, prefer: STRINGS, avoid: STRINGS },
  required: ["reading", "prefer", "avoid"],
  additionalProperties: false,
} as const;

export const PORTRAIT_SCHEMA = {
  type: "object",
  properties: {
    veins: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: STRING,
          name: STRING,
          description: STRING,
          anchors: STRINGS,
          features: {
            type: "object",
            properties: { genres: INTS, directors: STRINGS, decades: INTS, tone: STRING },
            required: ["genres", "directors", "decades", "tone"],
            additionalProperties: false,
          },
        },
        required: ["id", "name", "description", "anchors", "features"],
        additionalProperties: false,
      },
    },
    moods: {
      type: "object",
      properties: Object.fromEntries(PORTRAIT_MOODS.map((mood) => [mood, MOOD])),
      required: [...PORTRAIT_MOODS],
      additionalProperties: false,
    },
    never: {
      type: "array",
      items: {
        type: "object",
        properties: { type: STRING, value: STRING, evidence: STRING },
        required: ["type", "value", "evidence"],
        additionalProperties: false,
      },
    },
    explore: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: STRING,
          evidence: STRING,
          features: { type: "object", properties: { genres: INTS }, required: ["genres"], additionalProperties: false },
        },
        required: ["name", "evidence", "features"],
        additionalProperties: false,
      },
    },
  },
  required: ["veins", "moods", "never", "explore"],
  additionalProperties: false,
} as const;

/** The batch request params for one person's portrait. */
export const portraitParams = (input: PortraitInput, maxTokens = PORTRAIT_MAX_TOKENS) => ({
  model: GUSTO_MODEL,
  max_tokens: maxTokens,
  output_config: { format: { type: "json_schema" as const, schema: PORTRAIT_SCHEMA } },
  system: SYSTEM,
  messages: [{ role: "user" as const, content: JSON.stringify(input) }],
});

export type PortraitParams = ReturnType<typeof portraitParams>;

/** Parse Claude's text as JSON; null when it is not. */
export const parseJson = (text: string | null): unknown => {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
