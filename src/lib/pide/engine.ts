import type { Platform, TitleKind } from "@/db/enums";
import { NOWHERE, pickTmdbMatch, streamingPlatformsOf, whereToWatch, type TmdbHit, type Where } from "@/lib/pide/match";
import {
  buildPideParams,
  parsePideAnswer,
  proposalKey,
  proposalOf,
  type PideContext,
  type PideKind,
  type PideLibrary,
  type PideParams,
  type PideProposal,
} from "@/lib/pide/request";
import type { PedidoSummary } from "@/lib/pide/pedidos";
import { fitsWants, readWants, wantsSomething, type PideFacts } from "@/lib/pide/wants";
import type { WatchProvidersMxData } from "@/lib/watch-providers";

/**
 * FIL-I66-1 · one Para ti request end to end, with every outside call injected so it is tested
 * without the network. Claude writes its picks one by one; each is looked up on TMDB and checked
 * for Mexico as soon as it is complete, and handed to the page with its place in Claude's order
 * (the page shows them while Claude is still writing). Watched or dismissed titles are dropped.
 * When fewer than three survive, Claude is asked once more, told which ones Mexico does not offer.
 *
 * FIL-128 · a title also carries what its card draws (scores, runtime, genres, the poster's
 * colour, every platform): `details` reads them after the title is out, so the card never waits.
 * With «Mis plataformas» on (`scope: "mine"`) the second call happens when too few are on the
 * person's own platforms; what is elsewhere is kept for the deck's closing card.
 *
 * When the person describes or names one title, Claude marks which one it is (`match`). That title
 * is shown whatever they did with it and wherever it is: watched, dismissed, another kind, outside
 * their platforms, even off every service in Mexico. Finding it is the answer, so no second call.
 *
 * FIL-157 · when the request names a length or a genre, each title's runtime and genres (`facts`)
 * are read before it is shown and what does not fit is left out; the second call says which. The
 * scores still follow after the title, and any other request waits for nothing.
 */

export const PIDE_MIN = 3;
/** With «Mis plataformas» on: fewer than this on their own platforms asks Claude once more. */
export const PIDE_MINE_MIN = 5;

/** What the card shows besides the poster. All of it is optional: a title is good without it. */
export type PideDetails = {
  /** «Suspenso · Crimen»: its first two TMDB genres. */
  genre: string | null;
  runtimeMinutes: number | null;
  imdbRating: number | null;
  rtScore: number | null;
  metascore: number | null;
  /** The poster's colour, «r g b» (Catalog.posterAmbient): it lights the page. */
  posterAmbient: string | null;
};

export const NO_DETAILS: PideDetails = { genre: null, runtimeMinutes: null, imdbRating: null, rtScore: null, metascore: null, posterAmbient: null };

export type PideTitle = {
  /** `M603` / `S1396`, the key the rest of Para ti uses. */
  key: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  posterPath: string | null;
  why: string;
  where: Where;
  /** Already in their Quiero ver. */
  saved: boolean;
  /** Place in Claude's order across the request. */
  rank: number;
  /** Every known service it streams on in Mexico, the person's own first (the logos on the card). */
  platforms: Platform[];
  /** Which ask of its thread brought it: 0 the first, 1 the first refine… (FIL-128). */
  step?: number;
  /** The title the person was looking for, as Claude read their words: never filtered out of the deck. */
  match?: true;
} & PideDetails;

/** On the person's own platforms: what «Mis plataformas» keeps in the deck. */
export const isMine = (title: Pick<PideTitle, "where">) => title.where.tier === "mine";

/** The title the person asked Para ti to find: it stays in the deck whatever the switches say. */
export const isFound = (title: Pick<PideTitle, "match">) => title.match === true;

/** One line of the NDJSON stream /api/para-ti/pide sends. */
export type PideLine =
  | { type: "title"; title: PideTitle }
  | { type: "details"; key: string; details: PideDetails }
  | { type: "done"; source: "claude" | "tmdb"; pedido?: PedidoSummary }
  | { type: "error"; error: string };

export type PideDeps = {
  /** Sends the request; calls `onItem` with each pick as soon as Claude has written it. Returns the whole answer. */
  ask: (params: PideParams, onItem: (item: unknown) => void) => Promise<string | null>;
  search: (query: string, kind: TitleKind) => Promise<TmdbHit[]>;
  providers: (tmdbId: number, kind: TitleKind) => Promise<WatchProvidersMxData | null>;
  /** Keys (`M603`) the person watched, rated or dismissed: never proposed again. */
  excluded: ReadonlySet<string>;
  /** Keys in their Quiero ver. */
  saved: ReadonlySet<string>;
  platforms: readonly Platform[];
  /** What the card draws, read once the title is known to be in Mexico. Optional: without it the title goes bare. */
  details?: (title: PideTitle) => Promise<PideDetails | null>;
  /** Runtime and genres, read before the title is out when the request names a length or a genre (FIL-157). */
  facts?: (title: Pick<PideTitle, "tmdbId" | "kind">) => Promise<PideFacts | null>;
};

export type PideStats = { proposed: number; notFound: number; notInMexico: number; excluded: number; calls: number; found: number; unfit: number };

export type PideOutcome = { titles: PideTitle[]; stats: PideStats };

export const titleKeyOf = (kind: TitleKind, tmdbId: number) => `${kind === "SERIES" ? "S" : "M"}${tmdbId}`;

/** The other way: `M603` / `S1396` back to kind and TMDB id, or null for anything else. */
export const parseTitleKey = (key: unknown): { kind: TitleKind; tmdbId: number } | null => {
  if (typeof key !== "string") return null;
  const match = /^([MS])(\d{1,10})$/.exec(key);
  return match ? { kind: match[1] === "S" ? "SERIES" : "MOVIE", tmdbId: Number(match[2]) } : null;
};

type Checked = { kind: "ok"; title: PideTitle; label: string } | { kind: "notFound" | "notInMexico" | "excluded"; label: string };

const findHit = async (proposal: PideProposal, deps: PideDeps) => {
  const wanted = { title: proposal.title, originalTitle: proposal.originalTitle, year: proposal.year };
  const queries = [...new Set([proposal.originalTitle, proposal.title].filter(Boolean))];
  for (const query of queries) {
    const hit = pickTmdbMatch(await deps.search(query, proposal.kind).catch(() => []), wanted);
    if (hit) return hit;
  }
  return null;
};

const check = async (proposal: PideProposal, rank: number, deps: PideDeps): Promise<Checked> => {
  const label = `${proposal.originalTitle} (${proposal.year})`;
  const hit = await findHit(proposal, deps);
  if (!hit) return { kind: "notFound", label };
  const key = titleKeyOf(hit.kind, hit.tmdbId);
  // The title they are looking for is the answer even when they watched it or Mexico does not offer it.
  if (deps.excluded.has(key) && !proposal.match) return { kind: "excluded", label };
  const data = await deps.providers(hit.tmdbId, hit.kind).catch(() => null);
  const where = whereToWatch(data, deps.platforms) ?? (proposal.match ? NOWHERE : null);
  if (!where) return { kind: "notInMexico", label };
  return {
    kind: "ok",
    label,
    title: {
      key,
      tmdbId: hit.tmdbId,
      kind: hit.kind,
      name: hit.name,
      year: hit.year,
      posterPath: hit.posterPath,
      why: proposal.why,
      where,
      saved: deps.saved.has(key),
      rank,
      platforms: streamingPlatformsOf(data, deps.platforms),
      ...NO_DETAILS,
      ...(proposal.match ? { match: true as const } : {}),
    },
  };
};

const labelOf = (title: PideTitle) => `${title.name} (${title.year ?? "?"})`;

const kindFits = (kind: PideKind, title: PideTitle) => kind === "all" || title.kind === kind;

export const runPide = async (
  library: PideLibrary,
  context: PideContext,
  deps: PideDeps,
  onTitle: (title: PideTitle) => void = () => undefined,
  onDetails: (key: string, details: PideDetails) => void = () => undefined,
): Promise<PideOutcome | null> => {
  const stats: PideStats = { proposed: 0, notFound: 0, notInMexico: 0, excluded: 0, calls: 0, found: 0, unfit: 0 };
  const titles: PideTitle[] = [];
  const keys = new Set<string>();
  let rank = 0;
  let current = context;
  const reading: Array<Promise<void>> = [];
  // The card's extras come after the title is out; the answer waits for them so what is stored is whole.
  const readDetails = (title: PideTitle) => {
    if (!deps.details) return;
    reading.push(
      deps
        .details(title)
        .then((details) => {
          if (!details) return;
          Object.assign(title, details);
          onDetails(title.key, details);
        })
        .catch(() => undefined),
    );
  };
  const seeking = context.text.trim().length > 0;
  const wants = readWants(context.text, context.history);
  const picky = wantsSomething(wants);
  /** Claude read the words as one title they are looking for: its candidates and what is like them are not measured. */
  let searching = false;
  const mineOnly = context.scope === "mine" && deps.platforms.length > 0;
  // They asked for one title and it is here: that is the answer, however few came with it.
  const enough = () => titles.some((title) => title.match) || (mineOnly ? titles.filter(isMine).length >= PIDE_MINE_MIN : titles.length >= PIDE_MIN);
  for (let round = 0; round < 2; round++) {
    stats.calls++;
    const started = new Set<string>();
    const checks: Array<Promise<void>> = [];
    const missing: string[] = [];
    const unfit: string[] = [];
    const take = (given: PideProposal) => {
      // Nobody is looking for a title when nothing was typed («Hoy», «sorpréndeme»).
      const proposal: PideProposal = seeking || !given.match ? given : { title: given.title, originalTitle: given.originalTitle, year: given.year, kind: given.kind, why: given.why };
      if (started.has(proposalKey(proposal))) return;
      started.add(proposalKey(proposal));
      searching ||= proposal.match === true;
      const measured = picky && !searching;
      stats.proposed++;
      const place = rank++;
      checks.push(
        check(proposal, place, deps).then(async (item) => {
          if (item.kind !== "ok") {
            stats[item.kind]++;
            if (item.kind !== "excluded") missing.push(item.label);
            return;
          }
          if (keys.has(item.title.key) || !(item.title.match || kindFits(context.kind, item.title))) return;
          if (measured && deps.facts) {
            const facts = await deps.facts(item.title).catch(() => null);
            if (facts && !fitsWants(wants, item.title.kind, facts)) {
              stats.unfit++;
              unfit.push(item.label);
              return;
            }
            // The same title under another name may have arrived meanwhile.
            if (keys.has(item.title.key)) return;
          }
          keys.add(item.title.key);
          if (item.title.match) stats.found++;
          titles.push(item.title);
          onTitle(item.title);
          readDetails(item.title);
        }),
      );
    };
    const text = await deps.ask(buildPideParams(library, current), (item) => {
      const proposal = proposalOf(item);
      if (proposal) take(proposal);
    });
    // Whatever the stream did not hand over (a non-streaming client, a late item) comes from the whole answer.
    const proposals = parsePideAnswer(text);
    proposals?.forEach(take);
    await Promise.all(checks);
    if (!proposals && started.size === 0) {
      if (round === 0) return null;
      break;
    }
    if (enough()) break;
    current = {
      ...current,
      shown: [...context.shown, ...titles.map(labelOf)],
      unavailable: [...current.unavailable, ...missing],
      ...(unfit.length > 0 ? { unfit } : {}),
      ...(mineOnly ? { elsewhere: titles.filter((title) => !isMine(title)).map(labelOf) } : {}),
    };
  }
  await Promise.all(reading);
  titles.sort((a, b) => a.rank - b.rank);
  return { titles, stats };
};
