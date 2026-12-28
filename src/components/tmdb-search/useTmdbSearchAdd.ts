"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";
import { currentPushSubscription, hasServiceWorker } from "@/components/ServiceWorkerRegister";
import { retargetCurrentNav, useNavOrigin } from "@/components/NavOriginTracker";
import { useTmdbDiscoverSearch } from "@/components/tmdb-search/useTmdbDiscoverSearch";
import { useTmdbTitleActions } from "@/components/tmdb-search/useTmdbTitleActions";
import { titleMatchesKind } from "@/lib/catalog-filters";
import type { SelectableList } from "@/lib/list-selection";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import type { UserTmdbEntry } from "@/lib/queries";
import { pageKeyOf } from "@/lib/nav-origin";
import { buildPersonSearchHref, type DirectorHit, todayIso, type PersonRole, type PersonSearchContext } from "@/lib/person-filmography";
import { premiereToast } from "@/lib/premiere-toast";
import { buildSearchHref, type SearchKind, type SearchMode } from "@/lib/search-session";

type UseTmdbSearchAddArgs = {
  configuredTmdb: boolean;
  existing: UserTmdbEntry[];
  initialQuery?: string;
  initialResults?: TmdbCatalogResult[];
  initialError?: string | null;
  watchedDate?: string | null;
  defaultDestination?: "watchlist" | "watched";
  /** Every list of the user (diarias + propias), for «Agregar a lista». */
  lists?: SelectableList[];
  /** titleId → list ids, so the picker starts on what is already saved. */
  memberships?: Record<string, string[]>;
  /** Title pinned for tonight when the page loaded («Ver esta noche»). */
  pinnedTitleId?: string | null;
  /** `?tipo=persona`: the «Persona» chip is on. */
  initialMode?: SearchMode;
  /** `?tipo=pelicula|serie`: the chip survives a trip to a ficha and back. */
  initialKind?: SearchKind;
};

/** Push is on for this account on this device. */
const pushOnThisDevice = async () => {
  try {
    return hasServiceWorker() && typeof Notification !== "undefined" && Notification.permission === "granted" && Boolean(await currentPushSubscription());
  } catch {
    return false;
  }
};

/** A person being opened: painted from the tap while the server loads the filmography. */
export type PendingPerson = {
  id: number;
  name: string;
  profilePath: string | null;
  role: PersonRole;
};

export const useTmdbSearchAdd = ({
  configuredTmdb,
  existing,
  initialQuery = "",
  initialResults = [],
  initialError = null,
  watchedDate = null,
  defaultDestination = "watchlist",
  lists = [],
  memberships = {},
  pinnedTitleId: initialPinnedTitleId = null,
  initialMode = "titles",
  initialKind = "ALL",
}: UseTmdbSearchAddArgs) => {
  const router = useRouter();
  const [kindFilter, setKindFilterState] = useState<SearchKind>(initialKind);
  const kindRef = useRef(kindFilter);

  const syncSearchUrl = useCallback(
    (trimmed: string, mode: SearchMode) => {
      if (typeof window === "undefined") {
        return;
      }
      // The person view owns its URL (`?persona=`); typing leaves it via navigation.
      if (new URLSearchParams(window.location.search).has("persona")) {
        return;
      }

      const href = buildSearchHref(trimmed, {
        watchedDate,
        watchedDestination: defaultDestination === "watched",
        mode,
        kind: kindRef.current,
      });
      // `null`, not the old state: Next takes the new address as its own. With the old one it put
      // the first address back when it refreshed after a save, and the search was gone (FIL-149).
      window.history.replaceState(null, "", href);
    },
    [defaultDestination, watchedDate],
  );

  const {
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
    isSearching,
    handleSearch,
    handleQueryChange,
    total,
    canLoadMore,
    isLoadingMore,
    loadMore,
  } = useTmdbDiscoverSearch({
    enabled: configuredTmdb,
    initialQuery,
    initialResults,
    initialError,
    initialMode,
    onSettled: syncSearchUrl,
  });

  const {
    catalog,
    pendingKey,
    pendingAction,
    isAdding,
    listIdsFor,
    listsError,
    pinnedTitleId,
    justPinnedKey,
    tonightError,
    handleAdd,
    handleRemoveWatchlist,
    handleSaveLists,
    handlePinTonight,
  } = useTmdbTitleActions({
    existing,
    watchedDate,
    lists,
    memberships,
    pinnedTitleId: initialPinnedTitleId,
    onError: setError,
    // A person's films bring their date: «Avísame» says what it did, not just «En Quiero ver».
    watchlistToast: async (result: TmdbCatalogResult & { date?: string | null }) => {
      const toast = premiereToast(result, todayIso(), await pushOnThisDevice());
      return (
        toast && {
          title: toast.title,
          description: toast.description,
          ...(toast.needsPush ? { action: { label: "Perfil", onClick: () => router.push("/perfil#avisos") } } : {}),
        }
      );
    },
  });

  /** The chip goes in the URL too, so «atrás» from a ficha lands on the same filtered results. */
  const setKindFilter = (kind: SearchKind) => {
    kindRef.current = kind;
    setKindFilterState(kind);
    syncSearchUrl(query, mode);
  };

  const [pendingPerson, setPendingPerson] = useState<PendingPerson | null>(null);
  const [isOpeningPerson, startOpenPerson] = useTransition();

  /** What a person's page keeps of the search it was opened from. */
  const searchContext: PersonSearchContext = {
    query,
    mode,
    kind: kindFilter,
    watchedDate,
    watchedDestination: defaultDestination === "watched",
  };

  /** A person card, «Ver filmografía» or a filmography link → the person view (a real history entry). */
  const openPerson = (hit: Pick<DirectorHit, "id" | "name" | "profilePath">, role: PersonRole = "director") => {
    setPendingPerson({ ...hit, role });
    startOpenPerson(() => {
      router.push(
        buildPersonSearchHref({
          personId: hit.id,
          role,
          name: hit.name,
          ...searchContext,
        }),
      );
    });
  };

  /**
   * The role menu: the same person in another role. A lateral move, not a new
   * page: the URL is replaced and the nav entry retargeted, so «‹ atrás» still
   * goes where it went (FIL-I4-6).
   */
  const switchPersonRole = (hit: Pick<DirectorHit, "id" | "name" | "profilePath">, role: PersonRole) => {
    const href = buildPersonSearchHref({
      personId: hit.id,
      role,
      name: hit.name,
      ...searchContext,
    });
    setPendingPerson({ ...hit, role });
    startOpenPerson(() => {
      retargetCurrentNav(href);
      router.replace(href, { scroll: false });
    });
  };

  const { origin, action: backTo } = useNavOrigin();
  /**
   * Leave the person view for the search it came from: a real step back when the search is right
   * behind (same place in the list, no page piled on top), else its address.
   */
  const closePerson = () => {
    setPendingPerson(null);
    startOpenPerson(() => {
      if (origin && pageKeyOf(origin.href) === "/buscar" && backTo().kind === "back") {
        router.back();
        return;
      }
      router.push(
        buildSearchHref(query, {
          watchedDate,
          watchedDestination: defaultDestination === "watched",
          mode,
          kind: kindFilter,
        }),
      );
    });
  };

  const visibleResults = results.filter((result) =>
    titleMatchesKind(result.kind, kindFilter),
  );

  return {
    query,
    mode,
    changeMode,
    settledQuery,
    director,
    people,
    pendingPerson: isOpeningPerson ? pendingPerson : null,
    searchContext,
    openPerson,
    switchPersonRole,
    closePerson,
    catalog,
    error,
    pendingKey,
    pendingAction,
    hasSearched,
    kindFilter,
    setKindFilter,
    isSearching,
    isAdding,
    visibleResults,
    /** Titles loaded so far (every kind) and how many TMDB has (FIL-I22-4). */
    loadedCount: results.length,
    total,
    canLoadMore,
    isLoadingMore,
    loadMore,
    listIdsFor,
    listsError,
    pinnedTitleId,
    justPinnedKey,
    tonightError,
    handleSearch,
    handleQueryChange,
    handleAdd,
    handleRemoveWatchlist,
    handleSaveLists,
    handlePinTonight,
  };
};
