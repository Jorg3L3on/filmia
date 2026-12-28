"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { searchTmdbDiscover } from "@/app/actions/metadata";
import { answerOr } from "@/lib/action-answer";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import {
  SEARCH_DEBOUNCE_MS,
  normalizeSearchQuery,
  readSearchCache,
  writeSearchCache,
} from "@/lib/search-session";

/** What a search that never arrived brings: nothing, and its error. */
const NO_RESULTS = { results: [], director: null, page: 1, totalPages: 0, total: 0 };

type Options = {
  enabled: boolean;
  /** Keep only titles from this year (the «Lo mejor del año» mini search). */
  year?: number | null;
  kind?: "MOVIE" | "SERIES" | null;
};

/** Debounced TMDB multi search without URL sync (the /buscar hook owns the address bar). */
export const useOnboardingSearch = ({ enabled, year = null, kind = null }: Options) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TmdbCatalogResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  /** From the first letter to the answer. Plain state: a slow search never holds a step change. */
  const [isSearching, setIsSearching] = useState(false);
  const requestId = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filter = useCallback(
    (hits: TmdbCatalogResult[]) =>
      hits.filter(
        (hit) => (year == null || hit.year === year) && (kind == null || hit.kind === kind),
      ),
    [year, kind],
  );

  const run = useCallback(
    (raw: string) => {
      const trimmed = normalizeSearchQuery(raw);
      if (!enabled || !trimmed) {
        return;
      }
      const cached = readSearchCache(trimmed);
      if (cached) {
        requestId.current += 1;
        setIsSearching(false);
        setResults(filter(cached.results));
        setError(cached.error);
        setHasSearched(true);
        return;
      }
      const id = requestId.current + 1;
      requestId.current = id;
      setIsSearching(true);
      void (async () => {
        const { results: hits, error: searchError } = await answerOr(() => searchTmdbDiscover(trimmed), (error) => ({ ...NO_RESULTS, error }));
        if (id !== requestId.current) {
          return;
        }
        if (!searchError) {
          writeSearchCache(trimmed, { results: hits, error: null });
        }
        setResults(filter(hits));
        setError(searchError ?? null);
        setHasSearched(true);
        setIsSearching(false);
      })();
    },
    [enabled, filter],
  );

  const onQueryChange = (value: string) => {
    setQuery(value);
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!normalizeSearchQuery(value)) {
      requestId.current += 1;
      setResults([]);
      setHasSearched(false);
      setError(null);
      setIsSearching(false);
      return;
    }
    // Older results stay in sight while the new ones come, but they can no longer be tapped.
    requestId.current += 1;
    setIsSearching(enabled);
    timer.current = setTimeout(() => run(value), SEARCH_DEBOUNCE_MS);
  };

  const clear = () => onQueryChange("");

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  return { query, onQueryChange, submit: () => run(query), clear, results, error, hasSearched, isSearching };
};
