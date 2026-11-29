import type { TitleKind } from "@/db/schema";
import {
  rankByLikeness,
  rankParaTi,
  unitHash,
  type ParaTiCandidate,
  type ParaTiTitle,
  type RankContext,
} from "@/lib/para-ti/rank";
import { itemVector } from "@/lib/tonight/features";
import type { Portrait } from "@/lib/gusto/portrait";
import { filtersToParams } from "@/lib/para-ti/rank";
import type { TonightTitle } from "@/lib/tonight/types";

/**
 * The three ready shelves under «¿Qué se te antoja?» (FIL-I60-3), pure. They work with zero taps:
 * «Porque te gustó {título}» (or «Lo mejor valorado» at cold start), «Nuevo en tus plataformas»
 * and «Joyas que no has visto». Each holds up to 20; a shelf with fewer than 4 is left out.
 */

export const SHELF_SIZE = 20;
export const SHELF_MIN = 4;
/** «Nuevo en tus plataformas»: arrived on a platform within this many days. */
export const NEW_WINDOW_DAYS = 90;

export type ShelfId = "porque" | "mejor" | "nuevo" | "joyas" | `vena-${string}`;

/** `href`: «Ver en el mazo» (the vein shelves open their antojo filtered to the vein). */
export type Shelf = { id: ShelfId; title: string; titles: ParaTiTitle[]; href?: string };

/** A title of the library that can anchor «Porque te gustó…». */
export type AnchorCandidate = {
  tmdbId: number;
  kind: TitleKind;
  title: TonightTitle;
};

/** Liked enough to anchor: 8 or more (or Favoritas), watched. */
const ANCHOR_MIN_RATING = 8;
const ANCHOR_POOL = 5;

/**
 * The day's anchor: one of the five best-rated watched titles (latest first on ties), rotating by
 * day so the shelf changes without changing within a day.
 */
export const pickAnchor = (library: readonly AnchorCandidate[], seed: string): AnchorCandidate | null => {
  const liked = library
    .filter(
      ({ title }) =>
        title.watchedAt != null &&
        ((title.rating != null && title.rating >= ANCHOR_MIN_RATING) || title.listSlugs.includes("favoritas")),
    )
    .sort(
      (a, b) =>
        (b.title.rating ?? 0) - (a.title.rating ?? 0) ||
        (b.title.watchedAt?.getTime() ?? 0) - (a.title.watchedAt?.getTime() ?? 0),
    )
    .slice(0, ANCHOR_POOL);
  if (liked.length === 0) return null;
  return liked[Math.floor(unitHash(`${seed}:ancla`) * liked.length)] ?? liked[0]!;
};

export type ShelvesInput = {
  /** Every pool, all antojos (for the anchor shelf and «Lo mejor valorado»). */
  pool: readonly ParaTiCandidate[];
  /** The «joya» pool. */
  joyas: readonly ParaTiCandidate[];
  /** Catalog rows that arrived on a platform lately (`availableSince`), any pool. */
  arrivals: readonly ParaTiCandidate[];
  anchor: AnchorCandidate | null;
  /** TMDB «recommendations» of the anchor (tmdb ids), cached a day. */
  related: ReadonlySet<number>;
  now: Date;
};

const keep = (shelf: Shelf): Shelf[] => (shelf.titles.length >= SHELF_MIN ? [shelf] : []);

export const buildShelves = (input: ShelvesInput, context: RankContext): Shelf[] => {
  const base: RankContext = { ...context, limit: SHELF_SIZE };
  const shelves: Shelf[] = [];

  if (!context.scorer || !input.anchor) {
    shelves.push(
      ...keep({ id: "mejor", title: "Lo mejor valorado", titles: rankParaTi(input.pool, { ...base, scorer: null }) }),
    );
  } else {
    shelves.push(
      ...keep({
        id: "porque",
        title: `Porque te gustó ${input.anchor.title.name}`,
        titles: rankByLikeness(input.pool, itemVector(input.anchor.title), input.related, base),
      }),
    );
  }

  const since = input.now.getTime() - NEW_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  // On your platforms by definition: the switch does not apply to this shelf.
  const recent = input.arrivals.filter((candidate) => (candidate.availableSince?.getTime() ?? 0) >= since);
  const arrivals = rankParaTi(recent, {
    ...base,
    filters: { ...base.filters, onlyMine: true },
    limit: recent.length,
  });
  const arrivedAt = new Map(recent.map((candidate) => [candidate.catalogId, candidate.availableSince?.getTime() ?? 0]));
  arrivals.sort((a, b) => (arrivedAt.get(b.catalogId) ?? 0) - (arrivedAt.get(a.catalogId) ?? 0));
  shelves.push(...keep({ id: "nuevo", title: "Nuevo en tus plataformas", titles: arrivals.slice(0, SHELF_SIZE) }));

  shelves.push(...keep({ id: "joyas", title: "Joyas que no has visto", titles: rankParaTi(input.joyas, base) }));
  return shelves;
};

/** A vein needs this many of the person's own candidates for its shelf (FIL-I64-4). */
export const VEIN_SHELF_MIN = 12;
export const VEIN_SHELVES_MAX = 3;

/**
 * «Más de {veta}»: the person's candidates of one portrait vein, ranked, at most three shelves,
 * each opening the antojo where that vein has the most titles, filtered to it.
 */
export const veinShelves = (
  personal: ReadonlyArray<ParaTiCandidate & { antojo: string }>,
  portrait: Portrait | null,
  context: RankContext,
): Shelf[] => {
  if (!portrait) return [];
  const shelves: Shelf[] = [];
  for (const vein of portrait.veins) {
    const own = personal.filter((candidate) => candidate.vein === vein.id);
    const titles = rankParaTi(own, { ...context, limit: SHELF_SIZE });
    if (titles.length < VEIN_SHELF_MIN) continue;
    const byAntojo = new Map<string, number>();
    for (const candidate of own) byAntojo.set(candidate.antojo, (byAntojo.get(candidate.antojo) ?? 0) + 1);
    const antojo = [...byAntojo.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    const params = new URLSearchParams({ antojo, ...filtersToParams({ ...context.filters, vein: vein.id }) });
    shelves.push({ id: `vena-${vein.id}`, title: `Más de ${vein.name.toLowerCase()}`, titles, href: `/para-ti?${params}` });
    if (shelves.length >= VEIN_SHELVES_MAX) break;
  }
  return shelves;
};
