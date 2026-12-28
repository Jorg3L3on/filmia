import "@/components/tmdb-search/buscar.css";
import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchBodySkeleton } from "@/components/PageSkeletons";
import { TmdbSearchAdd } from "@/components/TmdbSearchAdd";
import type { PersonViewState } from "@/components/tmdb-search/PersonSearch";
import { loadPersonFilmography } from "@/app/actions/metadata";
import { getBuscarHistory } from "@/lib/history";
import { EMPTY_BUSCAR_HISTORY } from "@/lib/history/types";
import { getDecadeTitles, getFavoriteDirectors, getStartArrivals } from "@/lib/buscar-start";
import { isPersonRole } from "@/lib/person-filmography";
import { TmdbSearchUnavailable } from "@/components/TmdbSearchUnavailable";
import { metadataServicesConfigured } from "@/lib/metadata";
import {
  getAssignableLists,
  getUserListMembershipIndex,
  getUserStreamingPlatforms,
  getUserTmdbIndex,
} from "@/lib/queries";
import { parseOptionalIsoDate } from "@/lib/dates";
import { parseSearchKind, parseSearchMode } from "@/lib/search-session";
import { requireUserId } from "@/lib/session";
import { getPinnedTonightTitleId } from "@/lib/tonight-store";

export const metadata: Metadata = {
  title: "Buscar",
};

export const dynamic = "force-dynamic";

type SearchParams = {
  q?: string | string[];
  fecha?: string | string[];
  destino?: string | string[];
  tipo?: string | string[];
  persona?: string | string[];
  rol?: string | string[];
  nombre?: string | string[];
};

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

/** A real person id, or null: a broken one is a plain Buscar, with its history and start rows. */
const personIdOf = (params: SearchParams) => {
  const id = Number(single(params.persona));
  return Number.isInteger(id) && id > 0 ? id : null;
};

/** `?persona=<tmdbPersonId>&rol=director|reparto|fotografia|guion|musica` → the person view. */
const loadPersonView = async (params: SearchParams): Promise<PersonViewState | null> => {
  const personId = personIdOf(params);
  if (personId === null) {
    return null;
  }
  const rawRole = single(params.rol);
  const role = isPersonRole(rawRole) ? rawRole : "director";
  const name = single(params.nombre)?.trim() || null;
  const outcome = await loadPersonFilmography(personId, role);
  if (!outcome.ok) {
    return { kind: "error", error: outcome.error, personId, role, name, missing: outcome.missing };
  }
  const data = outcome.data.person.name
    ? outcome.data
    : { ...outcome.data, person: { ...outcome.data.person, name: name ?? "" } };
  return { kind: "ready", data };
};

export default function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    // On phones the search field is docked under the header (3.375 rem + gaps): start below it.
    <div className="mx-auto w-full max-w-2xl space-y-6 pt-[3.5rem] sm:pt-0 lg:max-w-4xl">
      <h1 className="sr-only">Buscar</h1>
      <Suspense fallback={<SearchBodySkeleton />}>
        <SearchBody searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const SearchBody = async ({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) => {
  const configured = metadataServicesConfigured();
  if (!configured.tmdb) {
    return <TmdbSearchUnavailable />;
  }

  const params = await searchParams;
  const initialQuery = typeof params.q === "string" ? params.q : "";
  const watchedDate = parseOptionalIsoDate(params.fecha);
  const markWatched =
    watchedDate != null ||
    (typeof params.destino === "string" && params.destino === "visto");
  const userId = await requireUserId();
  const onPerson = personIdOf(params) !== null;
  const [existing, lists, memberships, pinnedTitleId, person, startDirectors, startArrivals, platforms, startDecades, startHistory] = await Promise.all([
    getUserTmdbIndex(),
    getAssignableLists(),
    getUserListMembershipIndex(),
    markWatched ? null : getPinnedTonightTitleId(userId),
    loadPersonView(params),
    // The start screen can come back after clearing a search, so load it unless a person is open.
    onPerson ? [] : getFavoriteDirectors(userId).catch(() => []),
    onPerson ? [] : getStartArrivals(userId).catch(() => []),
    getUserStreamingPlatforms().catch(() => []),
    onPerson ? [] : getDecadeTitles(userId).catch(() => []),
    // «Tu historial» (FIL-IDEA44): skipped in Diario mode and while a person is open.
    markWatched || onPerson ? EMPTY_BUSCAR_HISTORY : getBuscarHistory(userId),
  ]);

  return (
    <TmdbSearchAdd
      configured={configured}
      existing={existing}
      initialQuery={initialQuery}
      watchedDate={watchedDate}
      defaultDestination={markWatched ? "watched" : "watchlist"}
      lists={lists.map(({ id, name, slug }) => ({ id, name, slug }))}
      memberships={memberships}
      pinnedTitleId={pinnedTitleId}
      initialMode={parseSearchMode(params.tipo)}
      initialKind={parseSearchKind(params.tipo)}
      person={person}
      startDirectors={startDirectors}
      startArrivals={startArrivals}
      startDecades={startDecades}
      startHistory={startHistory}
      hasPlatforms={platforms.length > 0}
    />
  );
};
