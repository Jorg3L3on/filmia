import type { AiGate } from "@/lib/ai/switch";
import { pickTmdbMatch, type TmdbHit } from "@/lib/pide/match";

/**
 * FIL-I82-5 · «Pedir borrador» in the /admin editor of Filmia's lists, pure. The admin pastes the
 * text of the source (an article, a transcript, a year-end list); Claude writes down only the
 * titles that text names, and says when it is not sure which one it means. Each one is then looked
 * up and crossed with Filmia's catalog and Mexico's availability by injected calls, so this is
 * tested without the network. A doubtful title is kept «por confirmar»: the list cannot be
 * published until the admin confirms or removes it. Nothing is ever published from here.
 */

export const DRAFT_MODEL = "claude-opus-5-5";
export const DRAFT_EFFORT = "low" as const;
export const DRAFT_MAX_TOKENS = 16000;
/** The pasted text Claude reads: long enough for a full article. */
export const DRAFT_TEXT_MAX = 20000;
export const DRAFT_TEXT_MIN = 20;
/** The most titles one draft keeps. */
export const DRAFT_TITLES_MAX = 60;

const SYSTEM = `Ayudas al editor de Filmia, una app mexicana para decidir qué ver, a armar una lista a partir de una fuente: un artículo, una entrevista, una transcripción o una lista de fin de año. Recibes el texto de la fuente tal cual.

Tu trabajo es anotar las películas y series que ese texto nombra como parte de la lista, en el orden en que aparecen. No recomiendas nada ni agregas títulos que el texto no nombra.

Reglas:
- Solo títulos que el texto menciona como parte de la lista; ignora los que solo se citan de pasada (por ejemplo «del director de…»).
- title: el nombre como aparece en el texto; original_title: el título original exacto si lo sabes, si no repite title; year: año de estreno (primera temporada en series), 0 si no lo sabes; kind: pelicula o serie.
- sure: false cuando dudes de cuál título es (nombre ambiguo, remake con el mismo nombre, no sabes el año o si es película o serie). Más vale marcar un título como dudoso que adivinar.
- No repitas títulos.
Responde solo con el JSON.`;

const STRING = { type: "string" } as const;

export const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    titles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: STRING,
          original_title: STRING,
          year: { type: "integer" },
          kind: { type: "string", enum: ["pelicula", "serie"] },
          sure: { type: "boolean" },
        },
        required: ["title", "original_title", "year", "kind", "sure"],
        additionalProperties: false,
      },
    },
  },
  required: ["titles"],
  additionalProperties: false,
} as const;

export const buildDraftParams = (text: string) => ({
  model: DRAFT_MODEL,
  max_tokens: DRAFT_MAX_TOKENS,
  output_config: { effort: DRAFT_EFFORT, format: { type: "json_schema" as const, schema: { ...DRAFT_SCHEMA } } },
  system: SYSTEM,
  messages: [{ role: "user" as const, content: `Texto de la fuente:\n\n${text.trim().slice(0, DRAFT_TEXT_MAX)}` }],
});

export type DraftParams = ReturnType<typeof buildDraftParams>;

export type DraftProposal = {
  title: string;
  originalTitle: string;
  year: number | null;
  kind: "MOVIE" | "SERIES";
  sure: boolean;
};

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

export const foldTitle = (value: string | null | undefined) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const proposalKey = (proposal: DraftProposal) => `${proposal.kind}:${foldTitle(proposal.originalTitle)}:${proposal.year ?? "?"}`;

/** Claude's answer as proposals; broken items and repeats are dropped. Null when unusable. */
export const parseDraftAnswer = (text: string | null): DraftProposal[] | null => {
  if (!text) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const items = (data as { titles?: unknown })?.titles;
  if (!Array.isArray(items)) return null;
  const seen = new Set<string>();
  return items.flatMap((item): DraftProposal[] => {
    const record = (item ?? {}) as Record<string, unknown>;
    const title = clean(record.title, 200);
    if (!title || (record.kind !== "pelicula" && record.kind !== "serie")) return [];
    const year = typeof record.year === "number" && Number.isInteger(record.year) && record.year >= 1888 && record.year <= 2100 ? record.year : null;
    const proposal: DraftProposal = {
      title,
      originalTitle: clean(record.original_title, 200) || title,
      year,
      kind: record.kind === "serie" ? "SERIES" : "MOVIE",
      sure: record.sure === true,
    };
    if (seen.has(proposalKey(proposal))) return [];
    seen.add(proposalKey(proposal));
    return [proposal];
  });
};

/**
 * The TMDB result the source meant. With a year, Para ti's rule (same year ±1, a matching name
 * first). Without one, the most popular hit whose name matches. `exact` only when both the name
 * and the year agree: anything else is «por confirmar».
 */
export const pickDraftMatch = (hits: readonly TmdbHit[], proposal: DraftProposal): { hit: TmdbHit; exact: boolean } | null => {
  const names = new Set([foldTitle(proposal.title), foldTitle(proposal.originalTitle)].filter(Boolean));
  const nameMatches = (hit: TmdbHit) => names.has(foldTitle(hit.name)) || names.has(foldTitle(hit.originalName));
  if (proposal.year != null) {
    const hit = pickTmdbMatch(hits, { title: proposal.title, originalTitle: proposal.originalTitle, year: proposal.year });
    return hit ? { hit, exact: hit.year === proposal.year && nameMatches(hit) } : null;
  }
  const named = hits.filter(nameMatches).sort((a, b) => b.popularity - a.popularity);
  return named[0] ? { hit: named[0], exact: false } : null;
};

export type DraftMatch = {
  catalogId: string;
  name: string;
  year: number | null;
  kind: "MOVIE" | "SERIES";
  posterPath: string | null;
  /** Name and year agree with what the source says. */
  exact: boolean;
  /** «En Netflix», «Renta en …», «No disponible en México»; null when nobody could look. */
  where: string | null;
};

export type DraftTitle = Omit<DraftMatch, "exact"> & {
  /** «Por confirmar»: Claude was not sure, or the catalog match is not exact. */
  pending: boolean;
};

export type DraftDeps = {
  ask: (params: DraftParams) => Promise<string | null>;
  /** Finds the title, makes sure it is in Filmia's catalog and reads where it can be seen in Mexico. */
  match: (proposal: DraftProposal) => Promise<DraftMatch | null>;
};

export type DraftOutcome =
  | { ok: true; titles: DraftTitle[]; notFound: string[] }
  | { ok: false; reason: "off" | "short" | "failed"; message: string };

export const DRAFT_MESSAGES = {
  off: "El borrador de Claude está apagado. Arma la lista a mano.",
  short: "Pega el texto de la fuente para pedir el borrador.",
  failed: "Claude no pudo leer la fuente ahora. Intenta otra vez o arma la lista a mano.",
} as const;

const fail = (reason: "off" | "short" | "failed"): DraftOutcome => ({ ok: false, reason, message: DRAFT_MESSAGES[reason] });

const label = (proposal: DraftProposal) => (proposal.year ? `${proposal.title} (${proposal.year})` : proposal.title);

/** One draft end to end. With the AI switch anything but on, Claude is never asked. */
export const runFilmiaListDraft = async (text: string, gate: AiGate, deps: DraftDeps): Promise<DraftOutcome> => {
  if (gate.state !== "on") return fail("off");
  if (text.trim().length < DRAFT_TEXT_MIN) return fail("short");
  const proposals = parseDraftAnswer(await deps.ask(buildDraftParams(text)));
  if (!proposals) return fail("failed");
  const kept = proposals.slice(0, DRAFT_TITLES_MAX);
  const matches = await Promise.all(kept.map((proposal) => deps.match(proposal).catch(() => null)));
  const titles: DraftTitle[] = [];
  const notFound: string[] = [];
  const ids = new Set<string>();
  kept.forEach((proposal, index) => {
    const match = matches[index];
    if (!match) {
      notFound.push(label(proposal));
      return;
    }
    if (ids.has(match.catalogId)) return;
    ids.add(match.catalogId);
    const { exact, ...title } = match;
    titles.push({ ...title, pending: !proposal.sure || !exact });
  });
  return { ok: true, titles, notFound };
};

/** A list with titles «por confirmar» stays a draft until each one is confirmed or removed. */
export const pendingPublishProblem = (pendingCount: number) =>
  pendingCount > 0
    ? `Confirma o quita ${pendingCount === 1 ? "el título «por confirmar»" : `los ${pendingCount} títulos «por confirmar»`} antes de publicar.`
    : null;
