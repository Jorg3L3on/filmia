import type { PortraitInput } from "@/lib/gusto/portrait-request";
import { readWants } from "@/lib/pide/wants";

/**
 * FIL-I66-1 · what Claude is asked when someone uses Para ti, pure. Claude proposes from
 * everything it knows: the person's words, their library (the same history «Tu gusto» reads) and
 * the titles that reached their platforms lately, which it cannot know. Filmia only checks where
 * each one can be seen afterwards. Never a name, email, user id or date travels.
 */

/** Jorge's call to change; Opus 5.5 is the default model for judgment work. */
export const PIDE_MODEL = "claude-opus-5-5";
export const PIDE_EFFORT = "low" as const;
export const PIDE_MAX_TOKENS = 16000;
/** How many Claude proposes per call: room for the ones Mexico does not offer. */
export const PIDE_PROPOSALS = 16;
/** When the person is looking for one title: how many it may be, and how many like it follow. */
export const PIDE_CANDIDATES = 3;
export const PIDE_ALIKE = 8;
/** Changes when the rules Claude follows change: an answer kept under the old rules is not reused. */
export const PIDE_RULES_VERSION = 3;
export const PIDE_TEXT_MAX = 300;
/** Refining keeps the last few requests and everything already shown. */
export const PIDE_HISTORY_MAX = 6;
export const PIDE_SHOWN_MAX = 120;

export type PideKind = "all" | "MOVIE" | "SERIES";
/** Where the person wants the picks from (FIL-128): only their own platforms, or anywhere in Mexico. */
export type PideScope = "mine" | "all";

export type PideLibrary = {
  input: PortraitInput;
  /** The stored «Tu gusto» veins, when Claude wrote them: a short read of the person. */
  veins: Array<{ name: string; description: string }>;
};

export type PideContext = {
  /** What the person typed now; empty means «sorpréndeme». */
  text: string;
  kind: PideKind;
  /** Earlier requests of this visit, oldest first (a refine reads them as a conversation). */
  history: string[];
  /** Titles already shown this visit, as «Name (year)». Claude must not repeat them. */
  shown: string[];
  /** Titles Claude proposed that Mexico does not offer (a retry is told so). */
  unavailable: string[];
  /** Streamed lately on the person's platforms: Claude cannot know these. */
  recent: Array<{ name: string; year: number | null; kind: "pelicula" | "serie"; platform: string }>;
  /** «Mis plataformas» is on (FIL-128): Claude sticks to what the person already pays for. */
  scope?: PideScope;
  /** Titles Claude proposed that are not on the person's platforms (a retry with `scope: "mine"` is told so). */
  elsewhere?: string[];
  /** Titles Claude proposed that are too long or of another genre (a retry is told so, FIL-157). */
  unfit?: string[];
};

const SYSTEM = `Eres quien recomienda en Filmia, una app mexicana para decidir qué ver. Una persona te dice qué se le antoja (o nada: entonces sorpréndela con algo que le vaya a gustar) y tú propones títulos con todo lo que sabes de cine y series, de cualquier país y época. Recomiendas como un amigo cinéfilo que conoce bien su gusto, no como un algoritmo de lo más popular.

Recibes su historial. Señales por título: stars:N = calificó con N de 10 (lo más fuerte); game:loved/liked/meh = respondió en un juego (más débil); watched = la vio sin calificar; saved = la guardó para ver; dropped = abandonó la serie; dismissed = pidió no verla. «never» es lo que no quiere ver. «vetas» es una lectura previa de su gusto.

Primero decide qué te pide. Hay dos casos:
A) Un antojo (un género, un ánimo, «algo como…», o nada): quiere recomendaciones. Aplican las Reglas tal cual y «es_la_que_busca» es false en todos.
B) Busca UN título concreto que no sabe o no recuerda cómo se llama, o que nombra: cuenta de qué trata, un personaje, una escena, quién sale, de dónde es («la película del maestro que mandan a otro estado», «cómo se llama la de…», «esa serie donde…»), o escribe el título o parte de él. No quiere recomendaciones: quiere ESE título. Entonces:
- El primero de la lista es ese título, con es_la_que_busca: true. Va aunque ya lo haya visto, calificado, guardado, abandonado o descartado, aunque no esté en sus plataformas ni se pueda ver en México, y aunque no sea del tipo pedido: para el título que busca no aplican esas reglas.
- Fíjate en cada detalle que da (de dónde es el personaje, su oficio, a dónde va, la época, el país, el idioma) y piensa en cine y series de cualquier país y tamaño: también lo mexicano y latinoamericano, lo reciente, lo poco conocido, y los remakes o versiones locales de una historia extranjera. Si varios títulos cuentan la misma historia, el bueno es el que coincide con los detalles, no el más famoso.
- Si encaja con más de uno o no estás seguro, pon hasta ${PIDE_CANDIDATES} candidatos con es_la_que_busca: true, el más probable primero. Si no reconoces ninguno, no inventes: ninguno lleva true y propones lo que más se acerque a lo que describe.
- El why de un candidato dice en qué coincide con lo que describió («Es la del náufrago que le habla a un balón»), sin spoilers.
- Después agrega hasta ${PIDE_ALIKE} parecidos para después (es_la_que_busca: false), con las Reglas normales.
- Si en «pidio_antes» buscaba un título y ahora da más pistas o dice que no era ese, sigue buscando ese título con las pistas nuevas: los candidatos de «ya_mostrados» no eran.

Reglas:
- En el caso A propón ${PIDE_PROPOSALS} títulos, el mejor primero (en el caso B, los candidatos y sus parecidos). Lo que pide manda; su gusto decide entre lo que cumple el pedido.
- Si hay «pidio_antes», lo de ahora AJUSTA ese pedido, no lo reemplaza: «más reciente» después de «una joya que nadie conoce» es una joya poco conocida y reciente. Solo cambia de tema si lo dice («otra cosa totalmente»).
- Nunca propongas algo que ya vio, calificó, abandonó o descartó, ni nada de «ya_mostrados». De lo que guardó (saved) pon como máximo 2 en toda la lista y nunca en los tres primeros lugares: ya lo conoce, tu trabajo es encontrarle algo nuevo.
- Mezcla: unos que casi seguro le gustan y otros menos conocidos que no habría encontrado solo. Evita repetir los mismos clásicos obvios si su historial muestra que ya conoce ese terreno.
- Puede verlo en sus plataformas o rentarlo; si dos opciones son igual de buenas, prefiere la que está en sus plataformas. «recientes» llegó hace poco a sus plataformas: úsalo si encaja.
- Si «donde» dice solo sus plataformas: propón únicamente títulos que, hasta donde sabes, están hoy en el catálogo de México de las plataformas de su historial («plataformas»), nada de renta ni de otros servicios. «fuera_de_sus_plataformas» son títulos que propusiste y no están ahí: no los repitas y busca en otra parte de esos catálogos.
- Respeta el tipo pedido (película, serie o ambos).
- Respeta la duración que pide. «duracion_maxima_min» es el tope en minutos para una película: ninguna puede pasarse, ni por poco; si no estás seguro de cuánto dura, no la pongas. En una serie, corta es una miniserie o de capítulos breves. Si habla de duración sin que venga el tope («que no sea eterna»), síguelo igual.
- Respeta el género que pide. Si viene «generos_pedidos», cada título tiene que ser ante todo de ese género: una comedia es una película hecha para reír, no un drama o un western con toques de humor.
- «no_cumplen» son títulos que propusiste y son más largos o de otro género que lo pedido: no los repitas y busca otros que sí cumplan.
- why: una línea en español de México, en segunda persona, máximo 120 caracteres, concreta y sin spoilers; si puedes, ancla en algo de su historial («Si te atrapó Zodiac…»). Nada genérico como «una gran película». Es solo el texto que verá la persona: sin corchetes, llaves ni comillas de formato.
- La persona ve cada título en cuanto lo escribes, así que la lista es final desde el primero: nunca te corrijas dentro de ella. Si dudas de un título, no lo escribas; cada why recomienda su propio título, nunca lo descarta ni habla de otro lugar de la lista.
- title: el nombre con que se conoce en México; original_title: el título original exacto; year: año de estreno (primera temporada en series).
- Solo títulos reales que existen. Si no estás seguro de que existe, no lo pongas.
Responde solo con el JSON.`;

const STRING = { type: "string" } as const;

export const PIDE_SCHEMA = {
  type: "object",
  properties: {
    picks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: STRING,
          original_title: STRING,
          year: { type: "integer" },
          kind: { type: "string", enum: ["pelicula", "serie"] },
          why: STRING,
          es_la_que_busca: { type: "boolean" },
        },
        required: ["title", "original_title", "year", "kind", "why", "es_la_que_busca"],
        additionalProperties: false,
      },
    },
  },
  required: ["picks"],
  additionalProperties: false,
} as const;

const KIND_WORDS: Record<PideKind, string> = { all: "películas o series", MOVIE: "solo películas", SERIES: "solo series" };

/** The library block: stable across one visit, so it sits in the cached system prefix. */
export const libraryBlock = (library: PideLibrary) =>
  JSON.stringify({
    historial: library.input.titles,
    listas: library.input.lists,
    reseñas: library.input.reviews,
    plataformas: library.input.platforms,
    never: library.input.never,
    vetas: library.veins,
  });

/** The turn: what they ask now, with the visit so far. */
export const requestBlock = (context: PideContext) => {
  const wants = readWants(context.text, context.history);
  return JSON.stringify({
    pide_ahora: context.text.trim().slice(0, PIDE_TEXT_MAX) || "Nada en especial: sorpréndeme con algo que me vaya a gustar.",
    tipo: KIND_WORDS[context.kind],
    pidio_antes: context.history.slice(-PIDE_HISTORY_MAX),
    ya_mostrados: context.shown.slice(-PIDE_SHOWN_MAX),
    no_disponibles_en_mexico: context.unavailable,
    recientes: context.recent,
    // Only said when «Mis plataformas» is on: an older request reads exactly as before.
    ...(context.scope === "mine" ? { donde: "solo sus plataformas", fuera_de_sus_plataformas: context.elsewhere ?? [] } : {}),
    // Only what they said (FIL-157): a request without length or genre reads exactly as before.
    ...(wants.maxMinutes != null ? { duracion_maxima_min: wants.maxMinutes } : {}),
    ...(wants.genres.length > 0 ? { generos_pedidos: wants.genres.join(wants.anyGenre ? " o " : " y ") } : {}),
    ...(context.unfit && context.unfit.length > 0 ? { no_cumplen: context.unfit } : {}),
  });
};

export const buildPideParams = (library: PideLibrary, context: PideContext) => ({
  model: PIDE_MODEL,
  max_tokens: PIDE_MAX_TOKENS,
  output_config: { effort: PIDE_EFFORT, format: { type: "json_schema" as const, schema: { ...PIDE_SCHEMA } } },
  system: [
    { type: "text" as const, text: SYSTEM },
    { type: "text" as const, text: `Historial de la persona:\n${libraryBlock(library)}`, cache_control: { type: "ephemeral" as const } },
  ],
  messages: [{ role: "user" as const, content: requestBlock(context) }],
});

export type PideParams = ReturnType<typeof buildPideParams>;

export type PideProposal = {
  title: string;
  originalTitle: string;
  year: number;
  kind: "MOVIE" | "SERIES";
  why: string;
  /** The title the person described or named (FIL-128): shown whatever they did with it and wherever it is. */
  match?: true;
};

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

const count = (text: string, char: string) => text.split(char).length - 1;

/**
 * FIL-67 · a reason as the person reads it: format leftovers at either end («…Ya en Max.]», a
 * stray quote or brace) are trimmed, and so is a closing «)» or «»» nothing opened.
 */
export const cleanWhy = (value: unknown): string => {
  let why = clean(value, 200);
  for (let before = ""; before !== why; ) {
    before = why;
    why = why.replace(/^[\s[\]{}"'`,;]+/, "").replace(/[\s[\]{}"'`,;]+$/, "");
    if (why.endsWith(")") && count(why, ")") > count(why, "(")) why = why.slice(0, -1);
    if (why.endsWith("»") && count(why, "»") > count(why, "«")) why = why.slice(0, -1);
  }
  return why.slice(0, 160).trim();
};

/**
 * FIL-68 · a reason in which Claude takes its own title back («Ojo: esta no; la cambio…»). Claude
 * streams each title as soon as it writes it, so a change of mind halfway leaves the rejected one
 * in the answer with the correction as its «why». Such a title is never shown. Accents are kept on
 * purpose: «la cambio» is Claude correcting itself, «lo cambió todo» is a reason.
 */
export const isSelfCorrection = (why: string) => {
  const text = why.toLowerCase();
  return (
    /^(ojo|nota|espera|aguas)\s*[:;,.!—–-]/.test(text) ||
    /^(corrijo|corrección|perdón|descartad[ao]|me equivoqué)/.test(text) ||
    /(^|[^\p{L}])(esta|esa) no\s*[;:,.!—–-]/u.test(text) ||
    /(^|[^\p{L}])(la|lo) (cambio|quito|descarto|reemplazo|sustituyo|retiro|tacho)([^\p{L}]|$)/u.test(text) ||
    /(^|[^\p{L}])(cámbia|quíta|descárta|reemplá[cz]a|ignóra|tácha)l[ao]([^\p{L}]|$)/u.test(text)
  );
};

/** One item of Claude's answer as a proposal, or null when it is broken (never repaired). */
export const proposalOf = (item: unknown): PideProposal | null => {
  const record = (item ?? {}) as Record<string, unknown>;
  const title = clean(record.title, 200);
  const originalTitle = clean(record.original_title, 200) || title;
  const year = record.year;
  const why = cleanWhy(record.why);
  if (isSelfCorrection(why)) return null;
  if (!title || typeof year !== "number" || !Number.isInteger(year) || year < 1888 || year > 2100) return null;
  if (record.kind !== "pelicula" && record.kind !== "serie") return null;
  return { title, originalTitle, year, kind: record.kind === "serie" ? "SERIES" : "MOVIE", why, ...(record.es_la_que_busca === true ? { match: true as const } : {}) };
};

export const proposalKey = (proposal: PideProposal) => `${proposal.kind}:${proposal.originalTitle.toLowerCase()}:${proposal.year}`;

/** Claude's answer as proposals; broken items and repeats are dropped. Null when unusable. */
export const parsePideAnswer = (text: string | null): PideProposal[] | null => {
  if (!text) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const picks = (data as { picks?: unknown })?.picks;
  if (!Array.isArray(picks)) return null;
  const seen = new Set<string>();
  return picks.flatMap((item): PideProposal[] => {
    const proposal = proposalOf(item);
    if (!proposal || seen.has(proposalKey(proposal))) return [];
    seen.add(proposalKey(proposal));
    return [proposal];
  });
};

/**
 * The picks already complete in a partial answer, while Claude is still writing: every `{…}`
 * closed inside the `picks` array, read with JSON.parse. Braces inside strings are skipped.
 */
export const completePicks = (partial: string): unknown[] => {
  const start = partial.indexOf("[", partial.indexOf('"picks"'));
  if (start < 0 || partial.indexOf('"picks"') < 0) return [];
  const out: unknown[] = [];
  let depth = 0;
  let from = -1;
  let inString = false;
  let escaped = false;
  for (let at = start + 1; at < partial.length; at++) {
    const char = partial[at]!;
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") {
      if (depth === 0) from = at;
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0 && from >= 0) {
        try {
          out.push(JSON.parse(partial.slice(from, at + 1)));
        } catch {
          // A broken item is skipped; the final parse decides.
        }
        from = -1;
      }
    } else if (char === "]" && depth === 0) break;
  }
  return out;
};
