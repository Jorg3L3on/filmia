import { unstable_cache } from "next/cache";
import type { TitleKind } from "@/db/enums";
import { parseWatchIds, WATCH_ID_PROPERTIES, type WatchIds } from "@/lib/provider-links";

/**
 * FIL-I66 · each service's own id for a title, from Wikidata (free, CC0, keyed by the TMDB id),
 * so «Abrir en Netflix» opens the movie instead of a search. Server only. A slow or failing
 * Wikidata answer is an empty set: the buttons keep the service's search.
 */

const ENDPOINT = "https://query.wikidata.org/sparql";
const TIMEOUT_MS = 2500;

const fetchWatchIds = async (kind: TitleKind, tmdbId: number): Promise<WatchIds> => {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return {};
  const props = WATCH_ID_PROPERTIES[kind];
  const tmdbProperty = kind === "SERIES" ? "P4983" : "P4947";
  const query = `SELECT ?p ?v WHERE { ?item wdt:${tmdbProperty} "${tmdbId}" . VALUES ?p { ${Object.values(props)
    .map((property) => `wdt:${property}`)
    .join(" ")} } ?item ?p ?v . }`;
  try {
    const response = await fetch(`${ENDPOINT}?format=json&query=${encodeURIComponent(query)}`, {
      headers: { Accept: "application/sparql-results+json", "User-Agent": "Filmia/1.0 (movie app; watch links)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return {};
    const data = (await response.json()) as { results?: { bindings?: Array<{ p?: { value?: string }; v?: { value?: string } }> } };
    return parseWatchIds(
      kind,
      (data.results?.bindings ?? []).map((row) => ({ property: (row.p?.value ?? "").split("/").pop() ?? "", value: row.v?.value ?? "" })),
    );
  } catch {
    return {};
  }
};

/** Cached a week per title: ids on a service rarely change. */
export const titleWatchIds = unstable_cache(fetchWatchIds, ["watch-ids", "v1"], { revalidate: 7 * 24 * 60 * 60 });
