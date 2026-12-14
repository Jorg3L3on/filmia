import { Suspense, type ReactNode } from "react";
import type { WatchIds } from "@/lib/provider-links";
import { AffinityChipSkeleton } from "@/components/affinity/AffinityChip";
import { FichaAffinityBlock } from "@/components/affinity/FichaAffinityBlock";
import { PeopleRail } from "@/components/ficha/PeopleRail";
import { TrailerButton } from "@/components/ficha/TrailerButton";
import { TitleFichaActions } from "@/components/TitleFichaActions";
import { TitleHero } from "@/components/TitleHero";
import { TitleListsPanel } from "@/components/TitleListsPanel";
import { TitlePosterRail } from "@/components/TitlePosterRail";
import { TitleSynopsis } from "@/components/TitleSynopsis";
import { WatchProvidersMx } from "@/components/WatchProvidersMx";
import { CinemaBadge } from "@/components/cine/CinemaBadge";
import { CinemaChip } from "@/components/cine/CinemaChip";
import { TitleKind } from "@/db";
import { awardChipLabel } from "@/lib/awards";
import { onlyMissingFields, type CatalogEnrichmentPatch } from "@/lib/catalog-enrich-core";
import { toDateInput } from "@/lib/dates";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { impliedRatingLabel } from "@/lib/piezas/core";
import { titleListMemberships } from "@/lib/list-membership";
import { formatRuntime, imdbTitleUrl, TITLE_KIND_LABEL } from "@/lib/labels";
import { getTmdbTrailer, isTmdbConfigured, tmdbBackdropUrl, type TmdbTitleExtras } from "@/lib/tmdb";
import type { AffinityCatalogRow, FichaAffinity } from "@/lib/affinity-store";
import type { Saga } from "@/lib/saga";
import type { DiaryLog } from "@/lib/title-preview";
import { peopleRailItems, type TmdbPerson } from "@/lib/tmdb-people";
import type { WatchProvidersResult } from "@/lib/watch-providers-cache";
import type { getCinemaRelease } from "@/lib/cine";
import { cinemaChipFor, isPrerelease, mxToday } from "@/lib/cine-core";
import type { getAssignableLists, getRelatedTitles, getTitleById, getUserStreamingPlatforms } from "@/lib/queries";

type TitleDetail = NonNullable<Awaited<ReturnType<typeof getTitleById>>>;
type CinemaRelease = Awaited<ReturnType<typeof getCinemaRelease>>;
type AssignableLists = Awaited<ReturnType<typeof getAssignableLists>>;
type UserPlatforms = Awaited<ReturnType<typeof getUserStreamingPlatforms>>;
type RelatedTitles = Awaited<ReturnType<typeof getRelatedTitles>>;

const posterBackdrop = (posterPath: string | null | undefined) =>
  posterPath ? `https://image.tmdb.org/t/p/w780${posterPath}` : null;

const titleMembership = (title: TitleDetail) => {
  const memberLists =
    title.listItems?.map(({ list }) => ({ id: list.id, name: list.name, slug: list.slug })) ?? [];
  const memberships = titleListMemberships(memberLists);
  return {
    memberListIds: title.listItems?.map((item) => item.listId) ?? [],
    inWatchlist: memberships.inWatchlist,
    listCount: memberships.lists.length,
  };
};

/** What the hero reads: a user's Title or a ficha preview's catalog row (FIL-I8). */
export type HeroSource = Pick<
  TitleDetail,
  | "id"
  | "name"
  | "originalName"
  | "posterPath"
  | "backdropPath"
  | "year"
  | "runtimeMinutes"
  | "kind"
  | "tmdbGenres"
  | "imdbRating"
  | "imdbId"
  | "awards"
  | "rtScore"
  | "metascore"
  | "rating"
  | "impliedRating"
  | "watchedAt"
  | "posterAmbient"
>;

export const heroProps = (
  title: HeroSource,
  extras: TmdbTitleExtras | null | undefined,
  options: {
    posterKey?: string;
    imdbPending?: boolean;
    affinity?: ReactNode;
    trailer?: ReactNode;
    cinema?: ReactNode;
    saga?: ReactNode;
  } = {},
) => {
  const posterPath = title.posterPath ?? extras?.posterPath ?? null;
  return {
    titleId: options.posterKey ?? title.id,
    name: title.name,
    originalName: title.originalName,
    posterPath,
    backdropSrc: extras?.backdropPath
      ? tmdbBackdropUrl(extras.backdropPath, "w1280")
      : title.backdropPath
        ? tmdbBackdropUrl(title.backdropPath, "w1280")
        : posterBackdrop(posterPath),
    year: title.year,
    runtimeLabel: formatRuntime(title.runtimeMinutes ?? extras?.runtimeMinutes),
    kindLabel: TITLE_KIND_LABEL[title.kind],
    genreLabel: parseStoredTmdbGenres(title.tmdbGenres)[0]?.name ?? extras?.genres[0]?.name ?? null,
    imdbRating: title.imdbRating,
    imdbHref: imdbTitleUrl(title.imdbId),
    imdbPending: options.imdbPending ?? false,
    rtScore: title.rtScore,
    metascore: title.metascore,
    awardLabel: awardChipLabel(title.awards),
    rating: title.rating,
    reaction: title.rating == null ? impliedRatingLabel(title.impliedRating) : null,
    watched: Boolean(title.watchedAt),
    posterAmbient: title.posterAmbient,
    affinity: options.affinity,
    trailer: options.trailer,
    cinema: options.cinema,
    saga: options.saga,
  };
};

export const TitleHeroFallback = ({
  title,
  extras,
  imdbPending,
  affinity,
  trailer,
  cinema,
  saga,
}: {
  title: TitleDetail;
  extras?: TmdbTitleExtras | null;
  imdbPending?: boolean;
  affinity?: ReactNode;
  trailer?: ReactNode;
  cinema?: ReactNode;
  saga?: ReactNode;
}) => <TitleHero {...heroProps(title, extras, { imdbPending, affinity, trailer, cinema, saga })} />;

export const TitleHeroBlock = async ({
  title,
  extrasPromise,
  scorePromise,
  affinity,
  trailer,
  cinema,
  saga,
}: {
  title: TitleDetail;
  extrasPromise: Promise<TmdbTitleExtras | null>;
  /** The OMDb score a row with an IMDb id but no score streams in (FIL-61); stored values win. */
  scorePromise?: Promise<CatalogEnrichmentPatch | null> | null;
  affinity?: ReactNode;
  trailer?: ReactNode;
  cinema?: ReactNode;
  saga?: ReactNode;
}) => {
  const [extras, score] = await Promise.all([extrasPromise, scorePromise ?? null]);
  const withScore = score ? { ...title, ...onlyMissingFields(score, title as Record<string, unknown>) } : title;
  return <TitleHero {...heroProps(withScore, extras, { affinity, trailer, cinema, saga })} />;
};

/**
 * The cinema chip in the hero (FIL-I23-3), streamed on its own: «● En cines · Horarios ›» or
 * «Llega el {día}», gone once the film streams flatrate in MX (same rule as the badge below).
 */
export const CinemaSlot = ({
  cinemaPromise,
  providersPromise,
  inWatchlist,
  titleName,
}: {
  cinemaPromise: Promise<CinemaRelease>;
  providersPromise: Promise<WatchProvidersResult>;
  inWatchlist: boolean;
  titleName: string;
}) => (
  <Suspense fallback={null}>
    <CinemaChipBlock cinemaPromise={cinemaPromise} providersPromise={providersPromise} inWatchlist={inWatchlist} titleName={titleName} />
  </Suspense>
);

const CinemaChipBlock = async ({
  cinemaPromise,
  providersPromise,
  inWatchlist,
  titleName,
}: {
  cinemaPromise: Promise<CinemaRelease>;
  providersPromise: Promise<WatchProvidersResult>;
  inWatchlist: boolean;
  titleName: string;
}) => {
  const [cinema, providers] = await Promise.all([cinemaPromise, providersPromise]);
  const release = cinemaChipFor(cinema, providers.data?.flatrate.length ?? 0);
  return release ? <CinemaChip release={release} inWatchlist={inWatchlist} today={mxToday()} titleName={titleName} /> : null;
};

/** Where the film lives in the user's lists; the hero chip reads `inWatchlist`. */
export const titleInWatchlist = (title: TitleDetail) => titleMembership(title).inWatchlist;

/** «▶ Tráiler» (FIL-I15-2), streamed on its own so the hero never waits for TMDB /videos. */
export const TrailerSlot = ({
  tmdbId,
  kind,
  titleName,
  backdropPath,
  extrasPromise,
}: {
  tmdbId: number | null;
  kind: TitleDetail["kind"];
  titleName: string;
  backdropPath: string | null;
  extrasPromise: Promise<TmdbTitleExtras | null>;
}) =>
  tmdbId ? (
    <Suspense fallback={null}>
      <TrailerBlock
        tmdbId={tmdbId}
        kind={kind}
        titleName={titleName}
        backdropPath={backdropPath}
        extrasPromise={extrasPromise}
      />
    </Suspense>
  ) : null;

const TrailerBlock = async ({
  tmdbId,
  kind,
  titleName,
  backdropPath,
  extrasPromise,
}: {
  tmdbId: number;
  kind: TitleDetail["kind"];
  titleName: string;
  backdropPath: string | null;
  extrasPromise: Promise<TmdbTitleExtras | null>;
}) => {
  const trailer = await getTmdbTrailer(tmdbId, kind);
  if (!trailer) {
    return null;
  }
  const backdrop = backdropPath ?? (await extrasPromise)?.backdropPath ?? null;
  return (
    <TrailerButton
      trailerKey={trailer.key}
      titleName={titleName}
      backdropSrc={backdrop ? tmdbBackdropUrl(backdrop, "w1280") : null}
    />
  );
};

/** The Catalog fields «Para ti» reads, from a flat ficha title (owned or preview). */
export const affinityRowOf = (title: {
  catalogId: string;
  tmdbId: number;
  kind: TitleDetail["kind"];
  name: string;
  year: number | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  tmdbGenres: unknown;
  tmdbKeywords: unknown;
  tmdbPeople: unknown;
  originalLanguage: string | null;
}): AffinityCatalogRow => ({
  id: title.catalogId,
  tmdbId: title.tmdbId,
  kind: title.kind,
  name: title.name,
  year: title.year,
  imdbRating: title.imdbRating,
  imdbVotes: title.imdbVotes,
  tmdbGenres: title.tmdbGenres,
  tmdbKeywords: title.tmdbKeywords,
  tmdbPeople: title.tmdbPeople,
  originalLanguage: title.originalLanguage,
});

/** The chip, streamed in its own boundary so the hero never waits for the profile. */
export const AffinitySlot = ({
  promise,
  titleName,
}: {
  promise: Promise<FichaAffinity | null>;
  titleName: string;
}) => (
  <Suspense fallback={<AffinityChipSkeleton />}>
    <FichaAffinityBlock promise={promise} titleName={titleName} />
  </Suspense>
);

export const TitleActionsBlock = async ({
  title,
  listsPromise,
  pinnedPromise,
  cinemaPromise,
  diaryLog = null,
}: {
  title: TitleDetail;
  listsPromise: Promise<AssignableLists>;
  pinnedPromise: Promise<string | null>;
  cinemaPromise?: ReturnType<typeof getCinemaRelease>;
  diaryLog?: DiaryLog | null;
}) => {
  const [assignableLists, pinnedTitleId, cinema] = await Promise.all([
    listsPromise,
    pinnedPromise,
    cinemaPromise ?? Promise.resolve(null),
  ]);
  const { memberListIds, inWatchlist, listCount } = titleMembership(title);

  return (
    <TitleFichaActions
      titleId={title.id}
      diaryLog={diaryLog}
      titleName={title.name}
      watched={Boolean(title.watchedAt)}
      watchedAt={title.watchedAt ? toDateInput(title.watchedAt) : null}
      watchedUndated={title.watchedUndated}
      inWatchlist={inWatchlist}
      listCount={listCount}
      rating={title.rating}
      review={title.review ?? null}
      platform={title.platform ?? null}
      pinnedTonight={pinnedTitleId === title.id}
      prerelease={isPrerelease(cinema, mxToday())}
      posterPath={title.posterPath}
      posterAmbient={title.posterAmbient}
      listsPanel={
        <TitleListsPanel
          titleId={title.id}
          lists={assignableLists}
          memberListIds={memberListIds}
          posterPath={title.posterPath}
        />
      }
    />
  );
};

/** Under the title (dirección A): the stored overview first, TMDB's when the row has none. */
export const TitleSynopsisBlock = async ({
  storedOverview,
  extrasPromise,
}: {
  storedOverview: string | null;
  extrasPromise: Promise<TmdbTitleExtras | null>;
}) => {
  const stored = storedOverview?.trim() || null;
  if (stored) {
    return <TitleSynopsis text={stored} />;
  }
  const extras = await extrasPromise;
  return <TitleSynopsis text={extras?.overview ?? null} />;
};

/** Dirección · Fotografía · reparto with photos (FIL-I4-5); nothing when TMDB has no usable names. */
export const TitlePeopleBlock = async ({
  peoplePromise,
  kind,
}: {
  peoplePromise: Promise<TmdbPerson[]>;
  kind: TitleDetail["kind"];
}) => <PeopleRail items={peopleRailItems(await peoplePromise, kind)} />;

export const TitleProvidersBlock = async ({
  providersPromise,
  platformsPromise,
  cinemaPromise,
  titleName,
  watchIdsPromise,
  kind,
}: {
  /** FIL-I66: each service's own id for the title, so its chip opens the title itself. */
  watchIdsPromise?: Promise<WatchIds>;
  kind?: TitleKind;
  providersPromise: Promise<WatchProvidersResult>;
  platformsPromise: Promise<UserPlatforms>;
  /** FIL-I59: each platform chip searches this title inside its service. */
  titleName: string;
  /** Cine (FIL-I17-4): the film's MX theatrical release, when it has one. */
  cinemaPromise?: Promise<CinemaRelease>;
}) => {
  const [watchProvidersResult, userPlatforms, cinema, watchIds] = await Promise.all([
    providersPromise,
    platformsPromise,
    cinemaPromise ?? null,
    watchIdsPromise ?? null,
  ]);
  // Once it streams in MX the theaters are old news.
  const showCinema = cinemaChipFor(cinema, watchProvidersResult.data?.flatrate.length ?? 0);

  const providers = (
    <WatchProvidersMx
      data={watchProvidersResult.data}
      titleName={titleName}
      userPlatforms={userPlatforms}
      tmdbConfigured={isTmdbConfigured()}
      stale={watchProvidersResult.stale}
      deep={kind ? { ids: watchIds, kind } : undefined}
    />
  );
  if (!showCinema) {
    return providers;
  }
  return (
    <div className="space-y-3">
      <CinemaBadge release={showCinema} />
      {providers}
    </div>
  );
};

export const TitleRelatedBlock = async ({
  relatedPromise,
}: {
  relatedPromise: Promise<RelatedTitles>;
}) => {
  const related = await relatedPromise;
  if (related.length === 0) {
    return null;
  }

  return (
    <TitlePosterRail
      title="Relacionadas"
      ariaLabel="Títulos relacionados"
      titles={related}
    />
  );
};

/**
 * La saga (FIL-IDEA38), hero pill: «Saga <nombre> · parte X de Y» under the
 * ratings, which scrolls to the section. Streamed on its own; nothing while it
 * loads, without a saga, or on an error. Skeleton: the slot is wired, empty.
 */
export const SagaPillSlot = ({ sagaPromise }: { sagaPromise: Promise<Saga | null> }) => (
  <Suspense fallback={null}>
    <SagaPillBlock sagaPromise={sagaPromise} />
  </Suspense>
);

const SagaPillBlock = async ({ sagaPromise }: { sagaPromise: Promise<Saga | null> }) => {
  const saga = await sagaPromise;
  if (!saga) {
    return null;
  }
  // The pill itself lands with its own step.
  return null;
};

/** Anchor of the saga section: the hero pill scrolls here. */
export const SAGA_SECTION_ID = "la-saga";

/**
 * La saga (FIL-IDEA38), section between «Disponible en MX» (and your review)
 * and «Si te gustó»: every part in release order. Streamed behind its own
 * Suspense with no placeholder, so a ficha without a saga looks as it does
 * today and never waits. Skeleton: the slot is wired, empty.
 */
export const TitleSagaSlot = ({ sagaPromise }: { sagaPromise: Promise<Saga | null> }) => (
  <Suspense fallback={null}>
    <TitleSagaBlock sagaPromise={sagaPromise} />
  </Suspense>
);

const TitleSagaBlock = async ({ sagaPromise }: { sagaPromise: Promise<Saga | null> }) => {
  const saga = await sagaPromise;
  if (!saga) {
    return null;
  }
  // The row of posters lands with its own step.
  return null;
};

export const isSeriesTitle = (title: TitleDetail) => title.kind === TitleKind.SERIES;
