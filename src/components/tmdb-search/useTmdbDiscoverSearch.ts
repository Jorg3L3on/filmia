"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { searchPeople, searchTmdbDiscover } from "@/app/actions/metadata";
import { answerOr } from "@/lib/action-answer";
import type { DirectorHit, PersonHit } from "@/lib/person-filmography";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import {
  SEARCH_DEBOUNCE_MS,
  SEARCH_PAGE_SIZE,
  normalizeSearchQuery,
  readSearchCache,
  writeSearchCache,
  type CachedSearch,
  type SearchMode,
} from "@/lib/search-session";
import { showActionError } from "@/lib/toast-alerts";

/** What a search that never arrived brings: nothing, and its error. */
const NO_RESULTS = { results: [], director: null, page: 1, totalPages: 0, total: 0 };

type UseTmdbDiscoverSearchArgs = {
  enabled: boolean;
  initialQuery?: string;
  initialResults?: TmdbCatalogResult[];
  initialError?: string | null;
  /** Buscar's «Persona» chip searches people instead of titles. */
  initialMode?: SearchMode;
  /** Called with the settled query ("" when cleared) — Buscar syncs the URL here. */
  onSettled?: (trimmed: string, mode: SearchMode) => void;
};

/**
 * Buscar's TMDB search criteria (multi search, debounce, session cache, stale
 * request guard), shared by /buscar and the «Agregar título» sheet of a list.
 */
export const useTmdbDiscoverSearch = ({
  enabled,
  initialQuery = "",
  initialResults = [],
  initialError = null,
  initialMode = "titles",
  onSettled,
}: UseTmdbDiscoverSearchArgs) => {
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<SearchMode>(initialMode);
  const modeRef = useRef(initialMode);
  const [results, setResults] = useState<TmdbCatalogResult[]>(initialResults);
  const [director, setDirector] = useState<DirectorHit | null>(null);
  const [people, setPeople] = useState<PersonHit[]>([]);
  /** The words the current results answer (the field may already say more). */
  const [settledQuery, setSettledQuery] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [hasSearched, setHasSearched] = useState(Boolean(initialQuery.trim()));
  const [isSearching, startSearch] = useTransition();
  /** Words typed that no search has answered yet (the debounce): the list shows a skeleton from the first key (FIL-I22-4). */
  // A direct `?q=` load has words and no answer yet: skeleton from the first paint, not «Nada con esa búsqueda».
  const [typing, setTyping] = useState(enabled && Boolean(initialQuery.trim()) && initialResults.length === 0);
  /** Titles mode paging (FIL-I22-4): pages loaded, pages TMDB has, titles in all. */
  const [paging, setPaging] = useState({ pages: 1, totalPages: 0, total: initialResults.length });
  const [isLoadingMore, startLoadMore] = useTransition();
  const requestIdRef = useRef(0);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settledQueryRef = useRef("");
  useEffect(() => {
    settledQueryRef.current = settledQuery;
  }, [settledQuery]);

  const applySearch = useCallback((trimmed: string, value: Omit<CachedSearch, "at">) => {
    setSettledQuery(trimmed);
    setHasSearched(true);
    setTyping(false);
    setResults(value.results);
    setDirector(value.director ?? null);
    setPeople(value.people ?? []);
    setPaging({
      pages: value.pages ?? 1,
      totalPages: value.totalPages ?? 0,
      total: Math.max(value.total ?? 0, value.results.length),
    });
    setError(value.error);
  }, []);

  const runSearch = useCallback(
    (rawQuery: string, nextMode: SearchMode = modeRef.current) => {
      const trimmed = normalizeSearchQuery(rawQuery);
      if (!enabled || !trimmed) {
        return;
      }

      const cached = readSearchCache(trimmed, Date.now(), nextMode);
      if (cached) {
        requestIdRef.current += 1;
        applySearch(trimmed, cached);
        onSettled?.(trimmed, nextMode);
        return;
      }

      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      startSearch(async () => {
        setError(null);
        const value: Omit<CachedSearch, "at"> =
          nextMode === "person"
            ? await answerOr(() => searchPeople(trimmed), (error) => ({ people: [], error })).then(({ people: hits, error: searchError }) => ({
                results: [],
                people: hits,
                error: searchError ?? null,
              }))
            : await answerOr(() => searchTmdbDiscover(trimmed), (error) => ({ ...NO_RESULTS, error })).then(
                ({ results: hits, director: named, error: searchError, page, totalPages, total }) => ({
                  results: hits,
                  director: named,
                  error: searchError ?? null,
                  pages: page,
                  totalPages,
                  total,
                }),
              );
        if (requestId !== requestIdRef.current) {
          return;
        }

        // A failure is not an answer: kept, «Reintentar» would show it again for five minutes.
        if (!value.error) {
          writeSearchCache(trimmed, value, Date.now(), nextMode);
        }
        applySearch(trimmed, value);
        onSettled?.(trimmed, nextMode);
      });
    },
    [applySearch, enabled, onSettled],
  );

  const cancelDebounce = useCallback(() => {
    if (debounceTimer.current !== null) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
  }, []);

  const scheduleSearch = useCallback(
    (value: string) => {
      cancelDebounce();
      debounceTimer.current = setTimeout(() => {
        debounceTimer.current = null;
        runSearch(value);
      }, SEARCH_DEBOUNCE_MS);
    },
    [cancelDebounce, runSearch],
  );

  useEffect(() => cancelDebounce, [cancelDebounce]);

  const didMountSearch = useRef(false);

  useEffect(() => {
    if (didMountSearch.current || !initialQuery.trim() || !enabled) {
      return;
    }

    didMountSearch.current = true;
    runSearch(initialQuery);
  }, [enabled, initialQuery, runSearch]);

  const handleSearch = useCallback(() => {
    cancelDebounce();
    runSearch(query);
  }, [cancelDebounce, query, runSearch]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    const trimmed = normalizeSearchQuery(value);
    if (!trimmed) {
      cancelDebounce();
      requestIdRef.current += 1;
      setResults([]);
      setDirector(null);
      setPeople([]);
      setHasSearched(false);
      setTyping(false);
      setError(null);
      onSettled?.("", modeRef.current);
      return;
    }

    setTyping(trimmed !== settledQueryRef.current);
    scheduleSearch(trimmed);
  };

  /** «Cargar 20 más» (FIL-I22-4): the next TMDB page, appended and kept in the session cache. */
  const canLoadMore =
    mode === "titles" && hasSearched && !error && paging.totalPages > paging.pages;
  const loadMore = () => {
    const trimmed = settledQueryRef.current;
    if (!canLoadMore || !trimmed || isLoadingMore) {
      return;
    }
    const nextPage = paging.pages + 1;
    const requestId = requestIdRef.current;
    startLoadMore(async () => {
      const answer = await answerOr(() => searchTmdbDiscover(trimmed, nextPage), (error) => ({ ...NO_RESULTS, error }));
      // A newer search (or a cleared field) took over meanwhile: this page is not its.
      if (requestId !== requestIdRef.current) {
        return;
      }
      if (answer.error) {
        showActionError({ title: "No se pudieron cargar más", description: answer.error });
        return;
      }
      const known = new Set(results.map((hit) => `${hit.kind}:${hit.tmdbId}`));
      const merged = [...results, ...answer.results.filter((hit) => !known.has(`${hit.kind}:${hit.tmdbId}`))];
      const next = {
        pages: answer.page,
        totalPages: answer.totalPages,
        // People on the new page come off the count; never under what is on screen.
        total: Math.max(merged.length, paging.total - (SEARCH_PAGE_SIZE - answer.results.length)),
      };
      setResults(merged);
      setPaging(next);
      const cached = readSearchCache(trimmed, Date.now(), "titles");
      writeSearchCache(
        trimmed,
        { results: merged, error: null, director: cached?.director ?? null, ...next },
        Date.now(),
        "titles",
      );
    });
  };

  /** Titles ⇄ Persona: search the same words again in the other mode. */
  const changeMode = (nextMode: SearchMode) => {
    if (nextMode === modeRef.current) {
      return;
    }
    modeRef.current = nextMode;
    setMode(nextMode);
    cancelDebounce();
    if (normalizeSearchQuery(query)) {
      runSearch(query, nextMode);
    } else {
      onSettled?.("", nextMode);
    }
  };

  /** Drop query + results (e.g. when the sheet closes). */
  const reset = () => {
    cancelDebounce();
    requestIdRef.current += 1;
    setQuery("");
    setResults([]);
    setDirector(null);
    setPeople([]);
    setHasSearched(false);
    setTyping(false);
    setError(null);
  };

  return {
    query,
    mode,
    changeMode,
    settledQuery,
    results,
    director,
    people,
    error,
    setError,
    hasSearched,
    /** True from the first key until the answer lands (debounce included). */
    isSearching: isSearching || typing,
    handleSearch,
    handleQueryChange,
    reset,
    /** Paging (FIL-I22-4). */
    total: paging.total,
    canLoadMore,
    isLoadingMore,
    loadMore,
  };
};
