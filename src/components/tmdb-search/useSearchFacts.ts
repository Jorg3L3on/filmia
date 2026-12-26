"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSearchResultFacts } from "@/app/actions/search-facts";
import {
  PENDING_FACTS,
  SEARCH_FACTS_LOOKUP_LIMIT,
  searchFactsKey,
  type SearchFactsItem,
  type SearchResultFacts,
} from "@/lib/search-result-facts";
import type { TmdbCatalogResult } from "@/lib/tmdb";

/** After the first answer, ask once more for what the Catalog is still filling (~3 s in all), then give up quietly (FIL-I22-4). */
const RETRY_DELAYS_MS = [2500];
/** The IMDb line settles at the first retry (the person view's shelves wait for it, FIL-I30-4); availability may take another. */
const PENDING_RETRIES = 1;

const itemKey = (item: SearchFactsItem) => searchFactsKey(item.kind, item.tmdbId);

/** Buscar's wall (FIL-I98): the platform is on every poster, so every result is asked about and MX availability gets a second look. */
const WALL_FACTS = { chunked: true, retryDelaysMs: [2500, 3500] } as const;

/** Still filling: its IMDb line, or its MX availability (FIL-I30-1). */
const isFilling = (facts: SearchResultFacts | undefined) => Boolean(facts && (facts.pending || facts.providersPending));

type FactsSource = {
  /** The server action that answers (Buscar's results, or a whole filmography). */
  load?: (items: SearchFactsItem[]) => Promise<Record<string, SearchResultFacts>>;
  /** How many of `results` to ask about, in order. */
  limit?: number;
  /** Waits before each retry; a filmography's MX availability (FIL-I30-1) gets a second one. */
  retryDelaysMs?: readonly number[];
  /** Ask about every result, `limit` at a time (Buscar's wall after «Cargar 20 más»), not only the first `limit`. */
  chunked?: boolean;
};

/**
 * Row A's data line for the settled results (FIL-I8-4). Known facts are kept
 * for the visit, so going back and forth between searches asks only for what
 * is new; rows hold a skeleton while their first answer is on the way.
 */
export const useSearchFacts = (
  results: readonly Pick<TmdbCatalogResult, "kind" | "tmdbId">[],
  { load = getSearchResultFacts, limit = SEARCH_FACTS_LOOKUP_LIMIT, retryDelaysMs = RETRY_DELAYS_MS, chunked = false }: FactsSource = {},
) => {
  const [facts, setFacts] = useState<Record<string, SearchResultFacts>>({});
  const [loading, setLoading] = useState<ReadonlySet<string>>(() => new Set());
  const factsRef = useRef(facts);
  useEffect(() => {
    factsRef.current = facts;
  });

  const items = useMemo(
    () =>
      (chunked ? results : results.slice(0, limit)).map((result) => ({ tmdbId: result.tmdbId, kind: result.kind })),
    [results, limit, chunked],
  );
  const signature = items.map(itemKey).join(",");

  useEffect(() => {
    const ask = items.filter((item) => {
      const known = factsRef.current[itemKey(item)];
      return !known || isFilling(known);
    });
    if (ask.length === 0) {
      return;
    }

    let cancelled = false;
    const timers: number[] = [];
    const askKeys = ask.map(itemKey);
    setLoading((current) => new Set([...current, ...askKeys]));

    const run = async (batch: SearchFactsItem[], attempt: number) => {
      let answer: Record<string, SearchResultFacts> = {};
      try {
        answer = await load(batch);
      } catch {
        answer = {};
      }
      if (cancelled) {
        return;
      }
      const last = attempt >= retryDelaysMs.length;
      const imdbSettled = attempt >= PENDING_RETRIES || last;
      setFacts((current) => {
        const next = { ...current };
        for (const item of batch) {
          const key = itemKey(item);
          const value = answer[key];
          if (value) {
            // Out of retries: show what it has, without a skeleton.
            next[key] = {
              ...value,
              pending: value.pending && !imdbSettled,
              providersPending: value.providersPending && !last,
            };
          } else if (!next[key]) {
            next[key] = { ...PENDING_FACTS, pending: false };
          }
        }
        return next;
      });
      setLoading((current) => {
        const next = new Set(current);
        for (const item of batch) {
          next.delete(itemKey(item));
        }
        return next;
      });
      const stillPending = batch.filter((item) => isFilling(answer[itemKey(item)]));
      if (stillPending.length > 0 && !last) {
        timers.push(window.setTimeout(() => void run(stillPending, attempt + 1), retryDelaysMs[attempt]));
      }
    };

    for (let start = 0; start < ask.length; start += limit) {
      void run(ask.slice(start, start + limit), 0);
    }
    return () => {
      cancelled = true;
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
    };
    // `signature` stands for `items`: a new array with the same results is not a new search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return useCallback(
    (result: Pick<TmdbCatalogResult, "kind" | "tmdbId">): SearchResultFacts | null => {
      const key = searchFactsKey(result.kind, result.tmdbId);
      return facts[key] ?? (loading.has(key) ? PENDING_FACTS : null);
    },
    [facts, loading],
  );
};

/** The facts of Buscar's poster wall: every result, also the ones «Cargar 20 más» brings. */
export const useWallFacts = (results: readonly Pick<TmdbCatalogResult, "kind" | "tmdbId">[]) =>
  useSearchFacts(results, WALL_FACTS);
