"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { PosterImage } from "@/components/PosterImage";
import { PUSH_SETTINGS_HREF, pushOnThisDevice, seekPushSettings, usePushHere } from "@/components/cine/usePushHere";
import { SearchShortcuts } from "@/components/tmdb-search/SearchShortcuts";
import type { SearchMenuTarget, SearchMenuVia } from "@/components/tmdb-search/SearchRowMenu";
import type { SearchRowStatus } from "@/components/tmdb-search/SearchResultRow";
import { useTmdbTitleActions } from "@/components/tmdb-search/useTmdbTitleActions";
import type { CineFilm } from "@/lib/cine";
import { mxToday } from "@/lib/cine-core";
import { watchlistAlertHint, watchlistAlertToast } from "@/lib/cine-visible-alert";
import type { SelectableList } from "@/lib/list-selection";
import type { UserTmdbEntry } from "@/lib/queries";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import { lookupTmdbCatalogEntry, tmdbCatalogKey } from "@/lib/tmdb-search-catalog";
import { ownedFichaHref, previewFichaHref } from "@/lib/title-preview";
import { posterFrame } from "@/lib/ui";

type CineActionsValue = {
  hrefFor: (film: CineFilm) => string;
  statusOf: (film: CineFilm) => SearchRowStatus;
  openMenu: (film: CineFilm, anchor: DOMRect, via: SearchMenuVia) => void;
  /** «Avísame» (FIL-I46-4): the same Quiero ver add the hold menu does, which arms the cine alert. */
  remind: (film: CineFilm) => void;
  /** Takes the film out of Quiero ver, and with it the premiere alert (FIL-100). */
  forget: (film: CineFilm) => void;
  /** An add is on its way for this film. */
  pendingFor: (film: CineFilm) => boolean;
  /** This device gets the notices; null until it answers. */
  push: boolean | null;
};

/** Long enough to read three lines and reach «Perfil». */
const PUSH_TOAST_MS = 9000;

const CineActionsContext = createContext<CineActionsValue | null>(null);

/** Posters outside a provider (tests, previews) still link to the TMDB preview. */
const fallback: CineActionsValue = {
  hrefFor: (film) => previewFichaHref("MOVIE", film.tmdbId),
  statusOf: () => null,
  openMenu: () => {},
  remind: () => {},
  forget: () => {},
  pendingFor: () => false,
  push: null,
};

export const useCineActions = () => useContext(CineActionsContext) ?? fallback;

const toResult = (film: CineFilm): TmdbCatalogResult => ({
  tmdbId: film.tmdbId,
  kind: "MOVIE",
  name: film.name,
  originalName: film.originalName,
  year: film.year,
  posterPath: film.posterPath,
  backdropPath: null,
  overview: null,
});

/**
 * Cine's posters behave like Buscar's results (FIL-I17-4): a tap opens the ficha — yours when
 * the film is in your Filmia, the TMDB preview otherwise — and holding one opens the same
 * anchored menu (Quiero ver, Vi esto, Ver esta noche, Agregar a lista, Ver ficha).
 */
export const CineActionsProvider = ({
  existing,
  lists,
  memberships,
  pinnedTitleId,
  children,
}: {
  existing: UserTmdbEntry[];
  lists: SelectableList[];
  memberships: Record<string, string[]>;
  pinnedTitleId: string | null;
  children: ReactNode;
}) => {
  const router = useRouter();
  const push = usePushHere();
  /** The films held so far, so the menu hint and the toast know the premiere day (FIL-I23-2). */
  const filmsRef = useRef(new Map<number, CineFilm>());
  const actions = useTmdbTitleActions({
    existing,
    lists,
    memberships,
    pinnedTitleId,
    watchlistToast: async (result) => {
      const film = filmsRef.current.get(result.tmdbId);
      if (!film) {
        return null;
      }
      const toast = watchlistAlertToast(film, mxToday(), await pushOnThisDevice());
      if (!toast) {
        return null;
      }
      return {
        title: toast.title,
        description: toast.description,
        ...(toast.needsPush
          ? { action: { label: "Perfil", onClick: () => { seekPushSettings(); router.push(PUSH_SETTINGS_HREF); } }, durationMs: PUSH_TOAST_MS }
          : {}),
      };
    },
  });
  const [menu, setMenu] = useState<SearchMenuTarget | null>(null);
  const [listsFor, setListsFor] = useState<TmdbCatalogResult | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const lookup = (tmdbId: number) => lookupTmdbCatalogEntry(actions.catalog, tmdbId, "MOVIE");
  const titleIdOf = (tmdbId: number) => {
    const id = lookup(tmdbId)?.titleId ?? null;
    return id && !id.startsWith("pending:") ? id : null;
  };
  const resultHref = (result: TmdbCatalogResult, titleId: string | null) =>
    titleId && !titleId.startsWith("pending:") ? ownedFichaHref(titleId) : previewFichaHref(result.kind, result.tmdbId);
  const resultStatus = (result: TmdbCatalogResult) => {
    const local = lookup(result.tmdbId);
    const status: SearchRowStatus = local?.watched ? "watched" : local?.inWatchlist ? "watchlist" : null;
    return { titleId: local?.titleId ?? null, status };
  };

  const value: CineActionsValue = {
    hrefFor: (film) => resultHref(toResult(film), titleIdOf(film.tmdbId)),
    statusOf: (film) => resultStatus(toResult(film)).status,
    openMenu: (film, anchor, via) => {
      filmsRef.current.set(film.tmdbId, film);
      setMenu({ result: toResult(film), anchor, via });
    },
    remind: (film) => {
      filmsRef.current.set(film.tmdbId, film);
      actions.handleAdd(toResult(film), "watchlist");
    },
    forget: (film) => actions.handleRemoveWatchlist(toResult(film)),
    pendingFor: (film) => actions.pendingKey === tmdbCatalogKey(film.tmdbId, "MOVIE"),
    push,
  };

  return (
    <CineActionsContext.Provider value={value}>
      {children}
      <SearchShortcuts
        menu={menu}
        onCloseMenu={closeMenu}
        listsFor={listsFor}
        onCloseLists={() => setListsFor(null)}
        statusOf={resultStatus}
        factsFor={() => null}
        logMode={false}
        logDate={null}
        pinnedTitleId={actions.pinnedTitleId}
        hrefFor={resultHref}
        lists={lists}
        listIdsFor={actions.listIdsFor}
        listsPending={actions.isAdding}
        listsError={actions.listsError}
        onAdd={actions.handleAdd}
        onPin={actions.handlePinTonight}
        onRemoveWatchlist={actions.handleRemoveWatchlist}
        // Nobody has seen a film that is not out yet, nor can see it tonight.
        releasedFor={(result) => {
          const film = filmsRef.current.get(result.tmdbId);
          return film?.status !== "upcoming" || film.mxReleaseDate <= mxToday();
        }}
        onPickLists={setListsFor}
        onSaveLists={actions.handleSaveLists}
        onOpenFicha={(href) => router.push(href)}
        watchlistHintFor={(result) => {
          const film = filmsRef.current.get(result.tmdbId);
          return film ? watchlistAlertHint(film, mxToday(), push) : null;
        }}
        liftFor={(result) => (
          <div className={`${posterFrame} h-full shadow-[0_24px_60px_rgb(0_0_0/0.7)]`}>
            <PosterImage name={result.name} posterPath={result.posterPath} ratio="fill" sizes="160px" />
          </div>
        )}
      />
    </CineActionsContext.Provider>
  );
};
