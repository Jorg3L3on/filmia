import { normalizeName, type Portrait } from "@/lib/gusto/portrait";
import { GUSTO_MODEL } from "@/lib/gusto/portrait-request";
import type { AntojoId } from "@/lib/para-ti/antojos";

/**
 * The deal (FIL-I64-5), pure: what Claude is sent to order one person's best candidates for one
 * antojo and write a reason per card, the fact check every reason passes before it is stored, and
 * how a stored deal orders the mazo. A reason that fails the check falls back to the scorer's.
 */

export const DEAL_TOP = 150;
export const DEAL_REASON_MAX = 110;
export const DEAL_MAX_REQUESTS_PER_RUN = 40;
/** Default answer budget; /admin can change both (FIL-56). */
export const DEAL_MAX_TOKENS = 16000;
export const DEAL_MAX_AGE_DAYS = 7;
/** New candidates since the deal that make it due again. */
export const DEAL_NEW_CANDIDATES = 20;
/** About one card in this many comes from «Quieres explorar». */
export const EXPLORE_EVERY = 6;

/** How a library title may be cited, and the words that go with it. */
export type FactSignal = "calificaste" | "te gustó" | "guardaste";

export type Fact = { name: string; signal: FactSignal };

export type DealCandidate = {
  id: string;
  name: string;
  year: number | null;
  genres: readonly string[];
  director: string | null;
  tone: string;
  platforms: readonly string[];
  source: string;
  seed: string | null;
};

export type DealCard = { catalogId: string; reason: string | null };

const SYSTEM = `Eres quien arma el mazo de Filmia (app mexicana de cine y series) para UNA persona y UN ánimo. Recibes su retrato de gusto, hasta ${DEAL_TOP} candidatos y un bloque de hechos (títulos de su historial y cómo los marcó).
Ordena los candidatos del que más le va a gustar al que menos, para ese ánimo y esta persona. Para cada uno escribe una razón en español de México, en segunda persona, de ${DEAL_REASON_MAX} caracteres o menos, verdadera y concreta.
Reglas de las razones: cita títulos de su historial SOLO si están en «hechos», entre comillas latinas «así», y con su verbo correcto: «calificaste» (o estrellas) solo si su señal es calificaste; «te gustó» si es te gustó o calificaste; «guardaste» solo si es guardaste. No inventes datos del candidato. No uses la palabra IA. Responde solo con el JSON.`;

const DEAL_SCHEMA = {
  type: "object",
  properties: {
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, reason: { type: "string" } },
        required: ["id", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["cards"],
  additionalProperties: false,
} as const;

/** Candidate ids sent to Claude are short and opaque (`c12`): no catalog ids, no user data. */
export const dealParams = (
  portrait: Portrait,
  antojo: AntojoId,
  candidates: readonly DealCandidate[],
  facts: readonly Fact[],
  maxTokens = DEAL_MAX_TOKENS,
) => ({
  model: GUSTO_MODEL,
  // 150 cards × a reason of up to 110 characters, in JSON: the whole budget goes to the answer
  // (thinking before it cut one deal off at 16,000 tokens in the local run).
  max_tokens: maxTokens,
  thinking: { type: "between_tools" as const },
  output_config: { format: { type: "json_schema" as const, schema: DEAL_SCHEMA } },
  system: SYSTEM,
  messages: [
    {
      role: "user" as const,
      content: JSON.stringify({
        animo: antojo,
        retrato: {
          vetas: portrait.veins.map((vein) => ({ name: vein.name, description: vein.description })),
          lectura: (portrait.moods as Record<string, unknown>)[antojo] ?? null,
        },
        candidatos: candidates.slice(0, DEAL_TOP).map((candidate, index) => ({ ...candidate, id: `c${index}` })),
        hechos: facts,
      }),
    },
  ],
});

export type DealParams = ReturnType<typeof dealParams>;

const QUOTED = /[«"“]([^»"”]{2,120})[»"”]/g;
const STARS = /★|estrella|calificaste|le diste|tu nota/i;
const SAVED = /guardaste|guardada|guardado/i;

/**
 * Whether a reason may be shown: short enough, every quoted title is in the facts, and the words
 * around a cited title match how the person marked it (stars only for what they rated, «guardaste»
 * only for what they saved). A reason with stars and no rated title cited fails too.
 */
export const reasonPasses = (reason: string, facts: readonly Fact[]): boolean => {
  const text = reason.trim();
  if (!text || text.length > DEAL_REASON_MAX) return false;
  if (/\bIA\b/.test(text)) return false;
  const known = new Map(facts.map((fact) => [normalizeName(fact.name), fact.signal]));
  const cited = [...text.matchAll(QUOTED)].map((match) => normalizeName(match[1]!));
  for (const name of cited) if (!known.has(name)) return false;
  // Unquoted mentions of a library title still have to be told right.
  for (const [name] of known) {
    if (name.length >= 4 && normalizeName(text).includes(name) && !cited.includes(name)) cited.push(name);
  }
  const signals = cited.map((name) => known.get(name)!);
  if (STARS.test(text) && !signals.includes("calificaste")) return false;
  if (SAVED.test(text) && !signals.includes("guardaste")) return false;
  return true;
};

/**
 * Claude's answer as cards: ids it was not sent are dropped (and duplicates), failing reasons
 * become null (the scorer's reason shows), and ids it left out are appended in the scorer's order.
 */
export const readDealAnswer = (
  raw: unknown,
  sent: readonly string[],
  byScore: readonly string[],
  facts: readonly Fact[],
): { cards: DealCard[]; failedReasons: number; unknownIds: number } | null => {
  const list = raw && typeof raw === "object" && Array.isArray((raw as { cards?: unknown }).cards) ? (raw as { cards: unknown[] }).cards : null;
  if (!list) return null;
  const seen = new Set<string>();
  const cards: DealCard[] = [];
  let failedReasons = 0;
  let unknownIds = 0;
  for (const item of list) {
    const record = (item ?? {}) as Record<string, unknown>;
    const index = typeof record.id === "string" && /^c\d{1,3}$/.test(record.id) ? Number(record.id.slice(1)) : -1;
    const catalogId = sent[index];
    if (!catalogId || seen.has(catalogId)) {
      unknownIds += 1;
      continue;
    }
    seen.add(catalogId);
    const reason = typeof record.reason === "string" && reasonPasses(record.reason, facts) ? record.reason.trim() : null;
    if (reason == null) failedReasons += 1;
    cards.push({ catalogId, reason });
  }
  for (const catalogId of byScore) {
    if (!seen.has(catalogId) && sent.includes(catalogId)) {
      seen.add(catalogId);
      cards.push({ catalogId, reason: null });
    }
  }
  return { cards, failedReasons, unknownIds };
};

export const parseDealCards = (raw: unknown): DealCard[] =>
  Array.isArray(raw)
    ? raw.flatMap((item) => {
        const record = (item ?? {}) as Record<string, unknown>;
        return typeof record.catalogId === "string"
          ? [{ catalogId: record.catalogId, reason: typeof record.reason === "string" ? record.reason : null }]
          : [];
      })
    : [];

export type DealState = { fetchedAt: Date; portraitAt: Date | null } | null;

/** Whether a person × antojo needs a new deal tonight. */
export const dealDue = (
  deal: DealState,
  portraitAt: Date | null,
  candidatesSince: number,
  now: Date,
) =>
  !deal ||
  (portraitAt != null && (deal.portraitAt == null || portraitAt.getTime() > deal.portraitAt.getTime())) ||
  candidatesSince >= DEAL_NEW_CANDIDATES ||
  now.getTime() - deal.fetchedAt.getTime() > DEAL_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;

/** Whether a stored deal still leads the mazo. */
export const dealFresh = (deal: DealState, now: Date) =>
  deal != null && now.getTime() - deal.fetchedAt.getTime() <= DEAL_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;

/**
 * The mazo's order with a deal: the deal's cards that pass today's filters, in its order, then the
 * rest by score; about one card in EXPLORE_EVERY is taken from «Quieres explorar», spread evenly.
 */
export const orderWithDeal = (
  byScore: readonly string[],
  deal: readonly DealCard[],
  explore: ReadonlySet<string>,
): string[] => {
  const allowed = new Set(byScore);
  const head = deal.map((card) => card.catalogId).filter((id) => allowed.has(id));
  const inHead = new Set(head);
  const base = [...head, ...byScore.filter((id) => !inHead.has(id))];
  const pickable = base.filter((id) => explore.has(id));
  if (pickable.length === 0) return base;
  const out: string[] = [];
  const used = new Set<string>();
  let next = 0;
  for (const id of base) {
    if (used.has(id)) continue;
    if ((out.length + 1) % EXPLORE_EVERY === 0) {
      while (next < pickable.length && used.has(pickable[next]!)) next += 1;
      if (next < pickable.length) {
        const extra = pickable[next]!;
        out.push(extra);
        used.add(extra);
        next += 1;
        if (extra === id) continue;
      }
    }
    if (used.has(id)) continue;
    out.push(id);
    used.add(id);
  }
  return out;
};
