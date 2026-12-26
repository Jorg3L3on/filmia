"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useNavLabel } from "@/components/NavOriginTracker";
import { SearchResultsSkeleton } from "@/components/PageSkeletons";
import { TmdbSearchUnavailable } from "@/components/TmdbSearchUnavailable";
import { TmdbSearchResults } from "@/components/TmdbSearchResults";
import { BuscarStart } from "@/components/tmdb-search/BuscarStart";
import { PersonStart } from "@/components/tmdb-search/history/PersonStart";
import {
  DirectorSuggestion,
  PersonMatches,
  pendingFromHit,
  PersonView,
  type PersonViewState,
} from "@/components/tmdb-search/PersonSearch";
import { DiaryBand } from "@/components/tmdb-search/DiaryBand";
import type { SearchRowStatus, SearchRowWiring } from "@/components/tmdb-search/SearchResultRow";
import { useDiaryRowLog } from "@/components/tmdb-search/useDiaryRowLog";
import { useDockSearchBridge } from "@/components/tmdb-search/useDockSearchBridge";
import type { SearchMenuTarget } from "@/components/tmdb-search/SearchRowMenu";
import { SearchShortcuts } from "@/components/tmdb-search/SearchShortcuts";
import {
  TmdbKindFilterChips,
  type BuscarChipValue,
} from "@/components/tmdb-search/TmdbKindFilterChips";
import { usePersonFilmography } from "@/components/tmdb-search/usePersonFilmography";
import { TmdbSearchForm } from "@/components/tmdb-search/TmdbSearchForm";
import { useFilmographyFacts } from "@/components/tmdb-search/useFilmographyFacts";
import { useSearchFacts } from "@/components/tmdb-search/useSearchFacts";
import { useSearchPeopleRow } from "@/components/tmdb-search/useSearchPeopleRow";
import { useSearchRecents } from "@/components/tmdb-search/useSearchRecents";
import { useTmdbSearchAdd } from "@/components/tmdb-search/useTmdbSearchAdd";
import type { StartArrival, StartDirector } from "@/lib/buscar-start";
import type { BuscarHistory } from "@/lib/history/types";
import type { DecadeTitle } from "@/lib/decades";
import type { SelectableList } from "@/lib/list-selection";
import { resolvePersonQuery, roleForDepartment, type PersonFilmography, type PersonHit } from "@/lib/person-filmography";
import { buildSearchHref, liveSearchState, type SearchKind, type SearchMode } from "@/lib/search-session";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import type { UserTmdbEntry } from "@/lib/queries";
import { lookupTmdbCatalogEntry, tmdbCatalogKey } from "@/lib/tmdb-search-catalog";
import { ownedFichaHref, previewFichaHref } from "@/lib/title-preview";

const WALL_FACTS = { chunked: true, retryDelaysMs: [2500, 3500] } as const;

type TmdbSearchAddProps = {
  configured: { tmdb: boolean; omdb: boolean };
  existing: UserTmdbEntry[];
  initialQuery?: string;
  initialResults?: TmdbCatalogResult[];
  initialError?: string | null;
  watchedDate?: string | null;
  defaultDestination?: "watchlist" | "watched";
  lists?: SelectableList[];
  memberships?: Record<string, string[]>;
  pinnedTitleId?: string | null;
  /** `?tipo=persona` (or its old name, `director`). */
  initialMode?: SearchMode;
  initialKind?: SearchKind;
  /** `?persona=…&rol=…`: the person view, loaded on the server. */
  person?: PersonViewState | null;
  /** Start screen: directors of your Favoritas and 4★+ titles. */
  startDirectors?: StartDirector[];
  /** «Llegó a tu plataforma» start row (FIL-I21-8). */
  startArrivals?: StartArrival[];
  /** «Explora por década» (FIL-I46-4): the library with its years. */
  startDecades?: DecadeTitle[];
  startHistory?: BuscarHistory; // «Tu historial» (FIL-IDEA44)
  /** Saved streaming platforms: a person's work can filter to them (FIL-I30-2). */
  hasPlatforms?: boolean;
};

export const TmdbSearchAdd = ({
  configured,
  existing,
  initialQuery = "",
  initialResults = [],
  initialError = null,
  watchedDate = null,
  defaultDestination = "watchlist",
  lists,
  memberships,
  pinnedTitleId: initialPinnedTitleId = null,
  initialMode = "titles",
  initialKind = "ALL",
  person = null,
  startDirectors = [],
  startArrivals = [],
  startDecades = [],
  startHistory,
  hasPlatforms = false,
}: TmdbSearchAddProps) => {
  const router = useRouter();
  const [start] = useState(() =>
    liveSearchState(typeof window === "undefined" ? null : window.location.search, {
      query: initialQuery,
      mode: initialMode,
      kind: initialKind,
    }),
  );
  const {
    query,
    mode,
    changeMode,
    settledQuery,
    director,
    people,
    pendingPerson,
    openPerson,
    switchPersonRole,
    closePerson,
    catalog,
    error,
    hasSearched,
    kindFilter,
    setKindFilter,
    isSearching,
    isAdding,
    pendingKey,
    pendingAction,
    visibleResults,
    loadedCount,
    total,
    canLoadMore,
    isLoadingMore,
    loadMore,
    listIdsFor,
    listsError,
    pinnedTitleId,
    handleSearch,
    handleQueryChange,
    handleAdd,
    handleRemoveWatchlist,
    handleSaveLists,
    handlePinTonight,
  } = useTmdbSearchAdd({
    configuredTmdb: configured.tmdb,
    existing,
    initialQuery: start.query,
    initialResults,
    initialError,
    watchedDate,
    defaultDestination,
    lists,
    memberships,
    pinnedTitleId: initialPinnedTitleId,
    initialMode: start.mode,
    initialKind: start.kind,
  });
  const logMode = defaultDestination === "watched";
  const { recents, remember, clear: clearRecents } = useSearchRecents();

  // A search earns a spot in «Recientes» once it led somewhere: a result or a person was opened.
  const rememberQuery = () => remember(settledQuery || query);

  /** FIL-I8: a result is its ficha (yours, or the preview by TMDB); Diario mode rides along. */
  const diaryLog = logMode ? { date: watchedDate } : null;
  const hrefFor = (result: TmdbCatalogResult, titleId: string | null) =>
    titleId && !titleId.startsWith("pending:")
      ? ownedFichaHref(titleId, diaryLog)
      : previewFichaHref(result.kind, result.tmdbId, diaryLog);
  const [menu, setMenu] = useState<SearchMenuTarget | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [listsFor, setListsFor] = useState<TmdbCatalogResult | null>(null);
  // The wall shows the platform on every poster: every result is asked about, and MX availability gets a second look.
  const factsFor = useSearchFacts(visibleResults, WALL_FACTS);
  // «Todos»: the people of that name, as a row of faces after the titles.
  const namedPeople = useSearchPeopleRow(settledQuery, mode === "titles" && kindFilter === "ALL" && hasSearched);

  // «Persona» chip: one clear match shows the person right here (URL stays
  // ?q=…&tipo=persona, so «atrás» never bounces back into it), in the role they are known for.
  const personResolution =
    mode === "person" && hasSearched && !isSearching
      ? resolvePersonQuery(people, settledQuery)
      : null;
  const inlinePerson = personResolution?.kind === "person" ? personResolution.hit : null;
  const inline = usePersonFilmography(inlinePerson, roleForDepartment(inlinePerson?.department));
  const personPage = person !== null || pendingPerson !== null;

  // The person on screen asks the Catalog about its whole work (useFilmographyFacts).
  const shownPerson: PersonFilmography | null = personPage
    ? person?.kind === "ready" && !pendingPerson
      ? person.data
      : null
    : inlinePerson && inline.state?.kind === "ready"
      ? inline.state.data
      : null;
  const filmographyFactsFor = useFilmographyFacts(shownPerson);
  const rowFactsFor = shownPerson ? filmographyFactsFor : factsFor;

  // Diario mode (FIL-I22-3): the check on each row, and «Registrada · día» once it logged here.
  const logFor = useDiaryRowLog({
    enabled: logMode,
    date: watchedDate,
    pendingKey,
    pendingAction,
    statusOf: (result) => statusOf(result).status,
    onLog: (result) => {
      rememberQuery();
      handleAdd(result, "watched");
    },
  });

  const rows: SearchRowWiring = {
    hrefFor,
    factsFor: rowFactsFor,
    logFor,
    pinnedTitleId,
    onPinTonight: (result) => {
      rememberQuery();
      handlePinTonight(result);
    },
    onAdd: (result, destination) => {
      rememberQuery();
      handleAdd(result, destination);
    },
    onRemoveWatchlist: handleRemoveWatchlist,
    savingFor: (result) => (pendingKey === tmdbCatalogKey(result.tmdbId, result.kind) ? pendingAction : null),
    onOpen: () => rememberQuery(),
    onMenu: (result, anchor, via) => {
      rememberQuery();
      setMenu({ result, anchor, via });
    },
  };
  // Buscar's wall: holding a poster opens the sheet with its data, not the anchored menu.
  const wallRows: SearchRowWiring = {
    ...rows,
    onMenu: (result, anchor, via) => {
      rememberQuery();
      setMenu({ result, anchor, via, peek: true });
    },
  };
  const openDirector: typeof openPerson = (hit) => {
    rememberQuery();
    openPerson(hit);
  };
  const openFound = (hit: PersonHit) => {
    rememberQuery();
    openPerson(hit, roleForDepartment(hit.department));
  };
  const switchRole = (role: PersonFilmography["role"]) => {
    if (shownPerson) {
      switchPersonRole(shownPerson.person, role);
    }
  };
  // «‹ Buscar · Animals» on the ficha a result opens; the person view names itself.
  const searchedFor = settledQuery.trim();
  useNavLabel(personPage ? null : searchedFor ? `Buscar · ${searchedFor}` : "Buscar");

  const statusOf = (result: TmdbCatalogResult) => {
    const local = lookupTmdbCatalogEntry(catalog, result.tmdbId, result.kind);
    const status: SearchRowStatus = local?.watched ? "watched" : local?.inWatchlist ? "watchlist" : null;
    return { titleId: local?.titleId ?? null, status };
  };

  const onChip = (value: BuscarChipValue) => {
    if (value === "PERSON") {
      changeMode("person");
      return;
    }
    setKindFilter(value);
    changeMode("titles");
  };

  /** Typing while a person is open goes back to searching (one navigation; the URL then follows the search). */
  const [leavingPerson, setLeavingPerson] = useState(false);
  if (!person && leavingPerson) {
    setLeavingPerson(false);
  }
  const onQueryChange = (value: string) => {
    handleQueryChange(value);
    if (person && !leavingPerson) {
      setLeavingPerson(true);
      router.replace(buildSearchHref(value, { mode }));
    }
  };

  // Mobile: the field lives in the dock; a person over a search turns its disc into «atrás» (FIL-I22-6).
  useDockSearchBridge({
    query,
    initialQuery: start.query,
    onQueryChange,
    onSubmit: handleSearch,
    backHref:
      personPage && query.trim()
        ? buildSearchHref(query, { watchedDate, watchedDestination: logMode, mode, kind: kindFilter })
        : null,
  });

  if (!configured.tmdb) {
    return <TmdbSearchUnavailable />;
  }

  return (
    <div className="space-y-6">
      {/* A person is a page of its own: the header's «Buscar» goes back to the field. */}
      {personPage ? null : <TmdbSearchForm query={query} onQueryChange={onQueryChange} onSearch={handleSearch} />}

      {personPage ? (
        <PersonView
          state={person}
          pending={pendingPerson}
          statusOf={statusOf}
          rows={rows}
          onRetry={() => router.refresh()}
          backLabel={query.trim() ? `Resultados de «${query.trim()}»` : null}
          onBack={closePerson}
          onSwitchRole={switchRole}
          hasPlatforms={hasPlatforms}
        />
      ) : (
        <>
          <div className="sticky top-[calc(4.25rem+env(safe-area-inset-top))] z-30 sm:top-[calc(3rem+env(safe-area-inset-top))] -mx-4 bg-canvas/90 px-4 py-2 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
            <TmdbKindFilterChips
              value={mode === "person" ? "PERSON" : kindFilter}
              onChange={onChip}
            />
          </div>

          {logMode ? (
            <DiaryBand
              date={watchedDate}
              exitHref={buildSearchHref(query, { mode, kind: kindFilter })}
            />
          ) : null}

          {error && (mode === "person" ? people.length > 0 : visibleResults.length > 0) ? (
            <p role="alert" className="rounded-xl border border-danger-line bg-danger-well px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}

          {mode === "person" ? (
            isSearching ? (
              <SearchResultsSkeleton />
            ) : inlinePerson ? (
              <PersonView
                state={inline.state}
                // Until the work lands, the name, the photo and the role come from the search itself.
                pending={inline.state ? null : pendingFromHit(inlinePerson)}
                statusOf={statusOf}
                rows={rows}
                onRetry={inline.retry}
                backLabel={null}
                onBack={() => undefined}
                onSwitchRole={switchRole}
                hasPlatforms={hasPlatforms}
                embedded
              />
            ) : personResolution?.kind === "choose" || (personResolution?.kind === "none" && !error) ? (
              <PersonMatches people={personResolution.kind === "choose" ? personResolution.hits : []} onOpen={openFound} />
            ) : hasSearched && error ? (
              <TmdbSearchResults
                results={[]}
                catalog={catalog}
                isSearching={false}
                hasSearched
                error={error}
                rows={rows}
                onRetry={handleSearch}
              />
            ) : null
          ) : (
            <>
              {director && !isSearching ? (
                <DirectorSuggestion director={director} onOpen={(hit) => openDirector(hit)} />
              ) : null}
              <TmdbSearchResults
                results={visibleResults}
                catalog={catalog}
                isSearching={isSearching}
                hasSearched={hasSearched}
                error={error}
                rows={wallRows}
                onRetry={handleSearch}
                kind={kindFilter}
                loadedCount={loadedCount}
                total={total}
                canLoadMore={canLoadMore}
                isLoadingMore={isLoadingMore}
                onLoadMore={loadMore}
                hint={
                  <p className="text-xs text-mist">Si no aparece, prueba con el título original o un año.</p>
                }
                query={settledQuery}
                onSearchPeople={() => changeMode("person")}
                onDropYear={onQueryChange}
                hasPlatforms={hasPlatforms}
                people={director ? namedPeople.filter((hit) => hit.id !== director.id) : namedPeople}
                onOpenPerson={openFound}
              />
            </>
          )}

          {/* The start screen leaves as soon as there is text: the skeleton takes its place (FIL-I22-4). */}
          {!hasSearched && !query.trim() ? (
            mode === "person" ? (
              <PersonStart directors={startDirectors} history={startHistory} showHistory={!logMode} />
            ) : (
              <BuscarStart
                recents={recents}
                directors={startDirectors}
                arrivals={startArrivals}
                decades={startDecades}
                history={startHistory}
                onPickRecent={onQueryChange}
                onClearRecents={clearRecents}
                logDate={logMode ? watchedDate : undefined}
              />
            )
          ) : null}
        </>
      )}

      <SearchShortcuts
        menu={menu}
        onCloseMenu={closeMenu}
        listsFor={listsFor}
        onCloseLists={() => setListsFor(null)}
        statusOf={statusOf}
        factsFor={rowFactsFor}
        logMode={logMode}
        logDate={watchedDate}
        pinnedTitleId={pinnedTitleId}
        hrefFor={hrefFor}
        lists={lists ?? []}
        listIdsFor={listIdsFor}
        listsPending={isAdding}
        listsError={listsError}
        onAdd={handleAdd}
        onPin={handlePinTonight}
        onPickLists={setListsFor}
        onSaveLists={handleSaveLists}
        onOpenFicha={(href) => router.push(href)}
        peekQuery={settledQuery}
      />

      <p className="sr-only">{isSearching ? "Buscando" : isAdding ? "Guardando" : ""}</p>
    </div>
  );
};
