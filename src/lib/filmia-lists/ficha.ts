/**
 * FIL-I87-1 · what the «Fichas» view of a Filmia list shows for one title, built from its stored
 * `Catalog` row: backdrop, facts, critic scores, awards, people with faces and where to watch it
 * in Mexico with links. Pure, so the page and the tests share it. Nothing here calls a paid API.
 */
import type { TitleKind, Platform } from "@/db/enums";
import { parseOmdbAwards } from "@/lib/awards";
import { parseTmdbGenres } from "@/lib/tmdb-details";
import { formatRuntime, imdbTitleUrl } from "@/lib/labels";
import { providerWatchHref, type WatchIds } from "@/lib/provider-links";
import { isAddOnChannel, isUserStreamingProvider, matchWatchProviderPlatform, providerDisplayName, streamingPlatformLogoUrl } from "@/lib/streaming-platforms";
import { tmdbBackdropUrl } from "@/lib/tmdb-images";
import { parseStoredTmdbPeople, peopleRailItems, type PeopleRailItem } from "@/lib/tmdb-people";
import type { WatchProviderOffer, WatchProvidersMxData } from "@/lib/watch-providers";

/** Faces shown in the ficha: the director first, then the cast in billing order. */
export const FICHA_PEOPLE_LIMIT = 10;
/** Logos in «Dónde verla»: enough to choose, never a wall. */
export const FICHA_PLATFORM_LIMIT = 5;

export type FichaCatalogRow = {
  tmdbId: number | null;
  kind: TitleKind;
  name: string;
  originalName: string | null;
  backdropPath: string | null;
  runtimeMinutes: number | null;
  tmdbGenres: unknown;
  overview: string | null;
  imdbId: string | null;
  imdbRating: number | null;
  rtScore: number | null;
  metascore: number | null;
  awards: string | null;
  tmdbPeople: unknown;
};

export type FichaAwards = {
  /** Óscares (or the series' Emmys) won; 0 when only nominated. */
  won: number;
  /** Major nominations, only when nothing was won. */
  nominated: number;
  /** «Óscar» or «Emmy»; null when there is no major award. */
  major: "Óscar" | "Emmy" | "Globo de Oro" | "BAFTA" | null;
  /** «2 Óscares», «Nominada a 3 Óscares». Null when there is no major award. */
  headline: string | null;
  /** «23 premios y 12 nominaciones en total». Null when OMDb has no totals. */
  totals: string | null;
};

export type FichaPlatform = {
  name: string;
  logoUrl: string | null;
  href: string | null;
  /** One of the person's own services. */
  mine: boolean;
  /** Rent or buy, not included in a subscription. */
  rent: boolean;
};

export type FilmiaFicha = {
  tmdbId: number | null;
  originalName: string | null;
  backdropUrl: string | null;
  runtime: string | null;
  genres: string[];
  overview: string | null;
  imdbRating: number | null;
  imdbHref: string | null;
  rtScore: number | null;
  metascore: number | null;
  awards: FichaAwards | null;
  people: PeopleRailItem[];
  platforms: FichaPlatform[];
};

const MAJOR_LABEL = { oscar: "Óscar", emmy: "Emmy", globe: "Globo de Oro", bafta: "BAFTA" } as const;
const MAJOR_PLURAL = { oscar: "Óscares", emmy: "Emmys", globe: "Globos de Oro", bafta: "BAFTA" } as const;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** OMDb's «Won 2 Oscars. 23 wins & 12 nominations total.» in Spanish, or null when there is nothing. */
export const fichaAwards = (raw: string | null | undefined): FichaAwards | null => {
  const summary = parseOmdbAwards(raw);
  if (!summary) return null;
  const { major, majorWon, majorNominated, wins, nominations } = summary;
  const headline = major
    ? majorWon > 0
      ? count(majorWon, MAJOR_LABEL[major], MAJOR_PLURAL[major])
      : `Nominada a ${count(majorNominated, MAJOR_LABEL[major], MAJOR_PLURAL[major])}`
    : null;
  const parts = [wins > 0 ? count(wins, "premio", "premios") : null, nominations > 0 ? count(nominations, "nominación", "nominaciones") : null].filter(
    (part): part is string => part !== null,
  );
  const totals = parts.length ? `${parts.join(" y ")} en total` : null;
  if (!headline && !totals) return null;
  return { won: majorWon, nominated: majorNominated, major: major ? MAJOR_LABEL[major] : null, headline, totals };
};

const platformLogo = (offer: WatchProviderOffer) => {
  const platform = matchWatchProviderPlatform(offer);
  return platform ? streamingPlatformLogoUrl(platform) : null;
};

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase("es") === b.trim().toLocaleLowerCase("es");

/**
 * «Dónde verla»: the subscriptions first (the person's own ones first), add-on channels left out;
 * only when nothing is included, the rent and buy offers. Each logo goes to the title on that
 * service when Wikidata knows its id, else the service's search, else TMDB's page for Mexico.
 */
export const fichaPlatforms = (
  data: WatchProvidersMxData | null,
  platforms: readonly Platform[],
  title: { name: string; kind: TitleKind; ids?: WatchIds | null },
): FichaPlatform[] => {
  if (!data) return [];
  const seen = new Set<string>();
  const pick = (offers: readonly WatchProviderOffer[], rent: boolean) =>
    offers
      .filter((offer) => !isAddOnChannel(offer))
      .map((offer) => ({ offer, name: providerDisplayName(offer) }))
      .filter(({ name }) => (seen.has(name) ? false : (seen.add(name), true)))
      .map(({ offer, name }) => ({
        name,
        // TMDB's logo, else Filmia's own one for that service.
        logoUrl: offer.logoUrl ?? platformLogo(offer),
        href: providerWatchHref(offer, title.name, data.link, { ids: title.ids, kind: title.kind }),
        mine: !rent && isUserStreamingProvider(offer, platforms),
        rent,
      }));
  const included = pick(data.flatrate, false).sort((a, b) => Number(b.mine) - Number(a.mine));
  const list = included.length ? included : [...pick(data.rent, true), ...pick(data.buy, true)];
  return list.slice(0, FICHA_PLATFORM_LIMIT);
};

/** Everything the ficha needs from one catalog row. */
export const filmiaFicha = (
  row: FichaCatalogRow,
  where: { data: WatchProvidersMxData | null; platforms: readonly Platform[]; ids?: WatchIds | null },
): FilmiaFicha => {
  const overview = row.overview?.trim() || null;
  return {
    tmdbId: row.tmdbId,
    originalName: row.originalName && !sameName(row.originalName, row.name) ? row.originalName : null,
    backdropUrl: tmdbBackdropUrl(row.backdropPath, "w1280"),
    runtime: row.runtimeMinutes ? formatRuntime(row.runtimeMinutes) : null,
    genres: parseTmdbGenres(row.tmdbGenres)
      .map((genre) => genre.name)
      .slice(0, 2),
    overview,
    imdbRating: row.imdbRating ?? null,
    imdbHref: imdbTitleUrl(row.imdbId),
    rtScore: row.rtScore ?? null,
    metascore: row.metascore ?? null,
    awards: fichaAwards(row.awards),
    people: peopleRailItems(parseStoredTmdbPeople(row.tmdbPeople), row.kind).slice(0, FICHA_PEOPLE_LIMIT),
    platforms: fichaPlatforms(where.data, where.platforms, { name: row.name, kind: row.kind, ids: where.ids }),
  };
};

/** FIL-90 · «En mis plataformas»: the film is included (not rent or buy) in a service they have. */
export const isOnMyPlatforms = (ficha: Pick<FilmiaFicha, "platforms">) => ficha.platforms.some((platform) => platform.mine && !platform.rent);
