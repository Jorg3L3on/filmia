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

/** After a failure, how long this process answers without asking Wikidata for that title again. */
const RETRY_AFTER_MS = 10 * 60 * 1000;
const MAX_FAILURES = 500;
const failures = new Map<string, number>();

class WatchIdsUnavailable extends Error {}

const rememberFailure = (key: string) => {
  failures.delete(key);
  if (failures.size >= MAX_FAILURES) {
    // A Map keeps insertion order: the first key is the oldest failure.
    failures.delete(failures.keys().next().value!);
  }
  failures.set(key, Date.now() + RETRY_AFTER_MS);
};

/** Throws on a failure, so that `unstable_cache` keeps only real answers (FIL-123). */
const fetchWatchIds = async (kind: TitleKind, tmdbId: number): Promise<WatchIds> => {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return {};
  const key = `${kind}:${tmdbId}`;
  // Checked in here, not before the cache: a title with ids already stored keeps them.
  if ((failures.get(key) ?? 0) > Date.now()) throw new WatchIdsUnavailable("Wikidata failed a moment ago");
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
    if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
    const data = (await response.json()) as { results?: { bindings?: Array<{ p?: { value?: string }; v?: { value?: string } }> } };
    failures.delete(key);
    return parseWatchIds(
      kind,
      (data.results?.bindings ?? []).map((row) => ({ property: (row.p?.value ?? "").split("/").pop() ?? "", value: row.v?.value ?? "" })),
    );
  } catch (cause) {
    rememberFailure(key);
    throw new WatchIdsUnavailable("Wikidata did not answer", { cause });
  }
};

/** Cached a week per title: ids on a service rarely change. v1 also held failures as `{}`. */
const cachedWatchIds = unstable_cache(fetchWatchIds, ["watch-ids", "v2"], { revalidate: 7 * 24 * 60 * 60 });

export const titleWatchIds = async (kind: TitleKind, tmdbId: number): Promise<WatchIds> => {
  try {
    return await cachedWatchIds(kind, tmdbId);
  } catch (error) {
    if (error instanceof WatchIdsUnavailable) return {};
    throw error;
  }
};
