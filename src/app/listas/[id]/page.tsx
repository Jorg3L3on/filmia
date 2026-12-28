import "@/components/lists/listas.css";
import "@/components/share/top/compartir-top.css";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addTitleToList } from "@/app/actions/lists";
import { AddTitleToListCta } from "@/components/AddTitleToListCta";
import { EmptyState } from "@/components/EmptyState";
import { ListTitlesView } from "@/components/ListTitlesView";
import { NavLabel } from "@/components/NavOriginTracker";
import {
  MinePlatformsEmpty,
  MinePlatformsSetupCta,
  MissingStreamingDataNote,
} from "@/components/MinePlatformsNotice";
import { ListsBodySkeleton } from "@/components/PageSkeletons";
import { PageHeader } from "@/components/PageHeader";
import { ShareButton } from "@/components/share/ShareButton";
import { CompartirTop } from "@/components/share/top/CompartirTop";
import {
  parseCatalogOrder,
  parseKindFilter,
  parsePlatformFilters,
  sortCatalogByTitle,
  titleMatchesKind,
} from "@/lib/catalog-filters";
import {
  emptyStateForList,
  isFixedListSlug,
  isSeriesStatusListSlug,
  moveTargets,
  WATCHLIST_SLUG,
} from "@/lib/lists";
import { slugify } from "@/lib/labels";
import { canOnList, shareableRoles } from "@/lib/list-access-core";
import { canWatchTogether } from "@/lib/group-access";
import { chosenOfList } from "@/lib/group-store";
import { getListPeople, getPeopleNames, getPendingRequests } from "@/lib/list-invites";
import { personFirstName } from "@/lib/person-avatar";
import { AvatarStack } from "@/components/lists/PersonAvatar";
import { ListHeaderActions } from "@/components/lists/ListHeaderActions";
import { YearTopEditar } from "@/components/lists/YearTopEditar";
import { seenOn, YearTopLista } from "@/components/lists/YearTopLista";
import { getWatchedMoviesOfYear, getYearTop } from "@/lib/cine-top-store";
import { parseEditar } from "@/lib/inicio/mejor-editar";
import { OwnerRequestsNotice } from "@/components/lists/SharedWithMe";
import { metadataServicesConfigured } from "@/lib/metadata";
import { cn } from "@/lib/cn";
import { buttonClass, focusRing } from "@/lib/ui";
import { listShareText } from "@/lib/share-card";
import { sharePath } from "@/lib/share-token";
import { getShareableTops } from "@/lib/share-top-store";
import { parseDeckCard } from "@/lib/nav-origin";
import { getAssignableLists, getListById, getTitleOptionsOutsideList, getUserStreamingPlatforms } from "@/lib/queries";
import { resolveCatalogAvailability } from "@/lib/streaming-platforms";
import { tmdbCatalogKey } from "@/lib/tmdb-search-catalog";
import { catalogHref, parseMinePlatforms } from "@/lib/catalog-href";
import { parseSeriesStatusFilter, titleMatchesSeriesStatus } from "@/lib/series";

export const dynamic = "force-dynamic";

export default function ListDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    minePlatforms?: string | string[];
    seriesStatus?: string | string[];
    kind?: string | string[];
    platform?: string | string[];
    sort?: string | string[];
    carta?: string | string[];
    editar?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<ListsBodySkeleton label="Cargando lista" />}>
      <ListDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ListDetail = async ({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    minePlatforms?: string | string[];
    seriesStatus?: string | string[];
    kind?: string | string[];
    platform?: string | string[];
    sort?: string | string[];
    carta?: string | string[];
    editar?: string | string[];
  }>;
}) => {
  const { id } = await params;
  const query = await searchParams;
  const minePlatforms = parseMinePlatforms(query.minePlatforms);
  const seriesStatus = parseSeriesStatusFilter(query.seriesStatus);
  const kindFilter = parseKindFilter(query.kind);
  const platforms = parsePlatformFilters(query.platform);
  const sort = parseCatalogOrder(query.sort);
  const [list, availableTitles, userPlatforms, assignable] = await Promise.all([
    getListById(id),
    getTitleOptionsOutsideList(id),
    getUserStreamingPlatforms(),
    getAssignableLists(),
  ]);

  if (!list) {
    notFound();
  }

  // Shared lists (FIL-I18): who is on it, who added what, who is asking to join.
  const [people, requests] = await Promise.all([
    getListPeople(list.id),
    list.role === "OWNER" ? getPendingRequests(list.id) : Promise.resolve([]),
  ]);
  const shared = people.length > 1;
  const addedByNames = shared
    ? await getPeopleNames(list.items.flatMap((item) => (item.addedByUserId ? [item.addedByUserId] : [])))
    : undefined;
  const ownerName = people.find((person) => person.role === "OWNER")?.name ?? null;
  const shareRoles = shareableRoles(list);
  // «Qué vemos juntos» (FIL-I19-3): lists with an editor, for the owner and editors.
  const together = canWatchTogether(list, list.role, people);
  const chosen = together ? await chosenOfList(list.id) : null;

  if (list.kind === "WATCHLIST" || list.slug === WATCHLIST_SLUG) {
    redirect("/watchlist");
  }
  const statusItems = list.items.filter(
    (item) =>
      titleMatchesKind(item.title.kind, kindFilter) &&
      titleMatchesSeriesStatus(item.title, seriesStatus),
  );
  const catalog = resolveCatalogAvailability(
    statusItems.map((item) => item.title),
    { platforms, minePlatforms, userPlatforms },
  );
  const visibleIds = new Set(catalog.titles.map((title) => title.id));
  const visibleItems = sortCatalogByTitle(
    catalog.needsSetup
      ? []
      : platforms.length > 0 || minePlatforms
        ? statusItems.filter((item) => visibleIds.has(item.title.id))
        : statusItems,
    sort,
  );
  const addAction = addTitleToList.bind(null, list.id);
  const configuredTmdb = metadataServicesConfigured().tmdb;
  const inListKeys = list.items.flatMap((item) =>
    item.title.tmdbId != null ? [tmdbCatalogKey(item.title.tmdbId, item.title.kind)] : [],
  );
  const fixed = isFixedListSlug(list.slug);
  // Each role sees only what it can use (FIL-I18): viewers just look.
  const isOwner = list.role === "OWNER";
  const canEditItems = canOnList(list.role, "edit_items");
  // «Series en progreso» / «Series abandonadas» las llena el estado de la serie.
  const automatic = isSeriesStatusListSlug(list.slug);
  // «Mi top de {año}» is built in Cine (only films of that year you saw): edit it there.
  const yearTop = list.kind === "YEAR_TOP" && list.year != null;
  const empty = emptyStateForList(list.slug);
  const filteredEmpty = list.items.length > 0 && visibleItems.length === 0;
  const clearHref = catalogHref(`/listas/${list.id}`, {});

  // The top of the year reads as a podium, not as a deck (FIL-I85-4), and is built right here (FIL-I85-5).
  if (yearTop && list.year != null && list.items.length > 0) {
    const year = list.year;
    const [watched, imdb, tops] = await Promise.all([
      isOwner ? getWatchedMoviesOfYear(list.userId, year) : [],
      getYearTop(year),
      isOwner ? getShareableTops(list.userId) : [],
    ]);
    const top = list.items.map((item) => ({
      id: item.title.id,
      catalogId: item.catalogId,
      name: item.title.name,
      posterPath: item.title.posterPath,
      rating: item.title.rating,
      // «La vi» in the add sheet marks a film seen with no real date: the page says «Vista», not a day.
      watchedAt: item.title.watchedUndated ? null : item.title.watchedAt,
    }));
    // Short on purpose: the row also holds the arrows.
    const meta = (rating: number | null, seen: string) => (rating != null ? `${seen} · nota ${rating}` : seen);
    return (
      <>
        <NavLabel label={`Listas · ${list.name}`} />
        <YearTopLista
          year={year}
          items={top}
          imdb={imdb}
          editor={
            isOwner ? (
              <YearTopEditar
                year={year}
                initial={parseEditar(query.editar)}
                top={top.map((film) => ({ titleId: film.id, name: film.name, posterPath: film.posterPath, rating: film.rating, meta: meta(film.rating, seenOn(film.watchedAt).replace("Vista el ", "")) }))}
                watched={watched.map((film) => ({ titleId: film.titleId, name: film.name, posterPath: film.posterPath, rating: film.rating, meta: meta(film.rating, "Vista") }))}
              />
            ) : null
          }
          actions={
            isOwner ? (
              <CompartirTop
                tops={tops}
                year={year}
                ariaLabel="Compartir tu top"
                className="cine-vidrio is-chico press-scale shrink-0"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="size-[18px] shrink-0" aria-hidden="true">
                  <path d="M12 15V4M8 7.5 12 4l4 3.5M7 11H5.5A1.5 1.5 0 0 0 4 12.5v6A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H17" />
                </svg>
                Compartir
              </CompartirTop>
            ) : null
          }
        />
      </>
    );
  }

  return (
    // Shell = Hoy's room: the deck tints the page with the hero poster's colour.
    <div className="diario-que-ver-shell list-sala space-y-6">
      <NavLabel label={`Listas · ${list.name}`} />
      <PageHeader
        title={list.name}
        description={list.description ?? undefined}
        backHref="/listas"
        backLabel="Todas las listas"
      />

      {/* One row while it fits: on a short phone the poster needs that height. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <ListHeaderActions
          add={
            automatic || yearTop || !canEditItems ? null : (
              <AddTitleToListCta
                action={addAction}
                titles={availableTitles}
                listId={list.id}
                configuredTmdb={configuredTmdb}
                inListKeys={inListKeys}
                pill
              />
            )
          }
          share={
            !isOwner
              ? null
              : shareRoles.length > 0
                ? {
                    mode: "invite",
                    listId: list.id,
                    listName: list.name,
                    roles: shareRoles,
                    publicShare: (
                      <ShareButton
                        key="public-share"
                        path={sharePath("lista", list.id)}
                        title={list.name}
                        text={listShareText(list.name, list.items.length)}
                        fileName={`${slugify(list.name) || "lista"}.png`}
                        ariaLabel="Mandar la vista pública"
                        className={buttonClass({ variant: "secondary", className: "shrink-0" })}
                      >
                        Vista pública
                      </ShareButton>
                    ),
                  }
                : {
                    mode: "public",
                    path: sharePath("lista", list.id),
                    title: list.name,
                    text: listShareText(list.name, list.items.length),
                    fileName: `${slugify(list.name) || "lista"}.png`,
                  }
          }
          edit={
            isOwner
              ? {
                  href: yearTop ? `/cine/mejor/${list.year}` : `/listas/${list.id}/editar`,
                  label: yearTop ? "Editar en Cine" : fixed ? "Editar descripción" : "Editar lista",
                }
              : null
          }
          membersHref={isOwner && shareRoles.length > 0 && !shared ? `/listas/${list.id}/miembros` : null}
          filters={{
            pathname: `/listas/${list.id}`,
            kind: kindFilter,
            platforms,
            sort: sort ?? undefined,
            minePlatforms,
            hasStreamingPlatforms: userPlatforms.length > 0,
            seriesStatus,
          }}
        />
        {shared ? (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/listas/${list.id}/miembros`}
              className={cn("inline-flex min-h-11 items-center gap-2 rounded-full text-sm text-fog hover:text-paper", focusRing)}
              aria-label={`Miembros: ${people.length} personas`}
            >
              <AvatarStack people={people} />
              {people.length} personas
            </Link>
            {isOwner ? null : (
              <span className="text-sm text-fog">Lista de {personFirstName(ownerName)}</span>
            )}
            {list.role === "VIEWER" ? (
              <span className="rounded-full border border-white/25 bg-white/[0.1] px-3 py-1 text-sm font-semibold text-paper">
                Solo ver
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {together ? (
        <div className="space-y-3">
          <Link
            href={`/listas/${list.id}/juntos`}
            className={cn("vidrio-panel press-scale flex items-center justify-between gap-3 px-4 py-2.5 text-paper", focusRing)}
          >
            <span>
              <span className="block text-base font-semibold leading-5">Qué vemos juntos</span>
              <span className="block text-sm leading-5 text-[#c4cad1]">Cruza los gustos de quienes ven hoy</span>
            </span>
            <span aria-hidden="true" className="text-lg">›</span>
          </Link>
          {chosen ? (
            <p className="text-sm text-fog">
              Vamos con esta:{" "}
              <Link href={`/titulos/${chosen.catalogId}`} className="font-semibold text-paper underline decoration-white/40 underline-offset-4">
                {chosen.name}
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}

      {isOwner ? (
        <OwnerRequestsNotice
          requests={requests.map((request) => ({ ...request, listId: list.id, listName: list.name }))}
        />
      ) : null}

      {list.items.length === 0 ? (
        // «Agregar» is already in the header: here only «Ir a Buscar».
        <EmptyState
          variant={empty.variant}
          title={empty.title}
          description={empty.description}
          actionHref={empty.actionHref}
          actionLabel={empty.actionLabel}
        />
      ) : catalog.needsSetup ? (
        <MinePlatformsSetupCta />
      ) : filteredEmpty && minePlatforms ? (
        <>
          <MissingStreamingDataNote count={catalog.missingCache} />
          <MinePlatformsEmpty
            userPlatforms={userPlatforms}
            actionHref={clearHref}
            hasFilters={Boolean(seriesStatus)}
          />
        </>
      ) : filteredEmpty ? (
        <EmptyState
          title="Nada con esos filtros"
          description="Esta lista no tiene títulos con los filtros elegidos. El estado de serie ignora películas."
          actionHref={clearHref}
          actionLabel="Quitar filtros"
        />
      ) : (
        <div className="list-sala-deck space-y-4">
          <MissingStreamingDataNote count={catalog.missingCache} />
          <ListTitlesView
            listId={automatic || !canEditItems ? undefined : list.id}
            moveLists={moveTargets(assignable, list.id)}
            items={visibleItems}
            platforms={platforms}
            initialCardId={parseDeckCard(query.carta)}
            addedByNames={addedByNames}
          />
        </div>
      )}
    </div>
  );
};
