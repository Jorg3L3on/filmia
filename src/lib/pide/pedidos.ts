import { NO_DETAILS, parseTitleKey, type PideTitle } from "@/lib/pide/engine";
import type { WhereTier } from "@/lib/pide/match";
import { PIDE_TEXT_MAX } from "@/lib/pide/request";

/**
 * FIL-128 · «Tus pedidos», pure. A pedido is one conversation with Para ti: the person's words in
 * order (`steps`: the ask, then each refine) and every title Claude proposed along the way, each
 * marked with the step that brought it. The last 30 per person are kept.
 */

export const PEDIDOS_KEEP = 30;
/** A conversation is cut here: older titles stay out of what is stored. */
export const PEDIDO_TITLES_MAX = 96;
export const PEDIDO_STEPS_MAX = 12;

export type Pedido = { id: string; steps: string[]; titles: PideTitle[] };

/** A pedido as the list draws it: no titles, only what the row needs. */
export type PedidoSummary = {
  id: string;
  steps: string[];
  count: number;
  saved: number;
  /** Up to three posters for the row's little fan. */
  posters: Array<string | null>;
  /** ISO time of its last ask. */
  updatedAt: string;
};

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The page makes the id (a UUID) so a new pedido has its place before Claude answers. */
export const isPedidoId = (value: unknown): value is string => typeof value === "string" && ID.test(value);

const TIERS = new Set<WhereTier>(["mine", "stream", "channel", "rent", "buy", "none"]);

const numberOrNull = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const textOrNull = (value: unknown) => (typeof value === "string" && value.length > 0 ? value : null);

/**
 * A stored title read back safely (FIL-128): rows written before the card had scores, runtime or
 * platforms come out with those empty, never broken. Null when it is not a title at all.
 */
export const readStoredTitle = (value: unknown): PideTitle | null => {
  const item = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  const where = item?.where && typeof item.where === "object" ? (item.where as Record<string, unknown>) : null;
  const parsed = parseTitleKey(item?.key);
  if (!item || !where || !parsed || typeof item.name !== "string" || typeof where.label !== "string" || !TIERS.has(where.tier as WhereTier)) return null;
  const platform = textOrNull(where.platform) as PideTitle["where"]["platform"];
  const platforms = Array.isArray(item.platforms) ? (item.platforms.filter((entry) => typeof entry === "string") as PideTitle["platforms"]) : platform ? [platform] : [];
  return {
    ...NO_DETAILS,
    key: item.key as string,
    tmdbId: parsed.tmdbId,
    kind: parsed.kind,
    name: item.name,
    year: numberOrNull(item.year),
    posterPath: textOrNull(item.posterPath),
    why: typeof item.why === "string" ? item.why : "",
    where: { tier: where.tier as WhereTier, label: where.label, platform },
    saved: item.saved === true,
    rank: numberOrNull(item.rank) ?? 0,
    platforms,
    step: numberOrNull(item.step) ?? 0,
    genre: textOrNull(item.genre),
    runtimeMinutes: numberOrNull(item.runtimeMinutes),
    imdbRating: numberOrNull(item.imdbRating),
    rtScore: numberOrNull(item.rtScore),
    metascore: numberOrNull(item.metascore),
    posterAmbient: textOrNull(item.posterAmbient),
    ...(item.match === true ? { match: true as const } : {}),
  };
};

export const readStoredTitles = (value: unknown): PideTitle[] => (Array.isArray(value) ? value.flatMap((item) => readStoredTitle(item) ?? []) : []);

export const readStoredSteps = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map((item) => item.slice(0, PIDE_TEXT_MAX)) : [];

/**
 * The deck's order for a conversation: the latest ask's titles first (they answer what was just
 * said), each ask in the order its titles arrived; nothing twice.
 */
export const deckOrder = (titles: readonly PideTitle[]): PideTitle[] => {
  const seen = new Set<string>();
  const unique = titles.filter((title) => (seen.has(title.key) ? false : (seen.add(title.key), true)));
  return unique
    .map((title, index) => ({ title, index }))
    .sort((a, b) => (b.title.step ?? 0) - (a.title.step ?? 0) || a.index - b.index)
    .map((entry) => entry.title);
};

/** An answer with the title the person was looking for in front (Claude's order among several), the rest as they came. */
export const foundFirst = <T extends { match?: true; rank: number }>(titles: readonly T[]): T[] => [
  ...titles.filter((title) => title.match).sort((a, b) => a.rank - b.rank),
  ...titles.filter((title) => !title.match),
];

/**
 * One more answer joins a conversation. `text` is the person's words for this turn; `null` means
 * «más de lo mismo» (another batch): no new step, the titles join the last one.
 */
export const addToPedido = (before: Pedido | null, id: string, text: string | null, arrived: readonly PideTitle[]): Pedido => {
  const steps = before ? [...before.steps] : [];
  if (text !== null || steps.length === 0) steps.push((text ?? "").trim().slice(0, PIDE_TEXT_MAX));
  const step = steps.length - 1;
  const known = new Set((before?.titles ?? []).map((title) => title.key));
  // The title they were looking for leads its answer, whenever its check came back.
  const fresh = foundFirst(arrived.filter((title) => !known.has(title.key))).map((title) => ({ ...title, step }));
  const titles = deckOrder([...(before?.titles ?? []), ...fresh]).slice(0, PEDIDO_TITLES_MAX);
  return { id, steps: steps.slice(-PEDIDO_STEPS_MAX), titles };
};

export const summaryOf = (pedido: Pedido, updatedAt: Date, saved: ReadonlySet<string> = new Set()): PedidoSummary => ({
  id: pedido.id,
  steps: pedido.steps,
  count: pedido.titles.length,
  saved: pedido.titles.filter((title) => title.saved || saved.has(title.key)).length,
  posters: pedido.titles.slice(0, 3).map((title) => title.posterPath),
  updatedAt: updatedAt.toISOString(),
});

/** «Sorpréndeme» for an ask with no words. */
export const stepLabel = (step: string) => step.trim() || "Sorpréndeme";

/** A conversation's short name for its chip: the first ask, cut. */
export const pedidoChipLabel = (steps: readonly string[], max = 22) => {
  const first = stepLabel(steps[0] ?? "");
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
};

/** «algo de suspenso › más oscura»: the whole conversation in one line. */
export const pedidoTrail = (steps: readonly string[]) => steps.map(stepLabel).join(" › ");

export type PedidoSection = "hoy" | "semana" | "antes";

/** Which block of «Tus pedidos» a conversation falls in, by Mexico City days. */
export const pedidoSection = (updatedAt: string, today: string, dayOf: (date: Date) => string): PedidoSection => {
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return "antes";
  if (dayOf(date) === today) return "hoy";
  const week = 7 * 24 * 60 * 60 * 1000;
  return new Date(`${today}T12:00:00Z`).getTime() - new Date(`${dayOf(date)}T12:00:00Z`).getTime() < week ? "semana" : "antes";
};
