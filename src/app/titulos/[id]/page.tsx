import { Suspense } from "react";
import { titleWatchIds } from "@/lib/watch-ids";
import { notFound, redirect } from "next/navigation";
import { findCatalogById } from "@/lib/catalog";
import { resolveMissingScore } from "@/lib/catalog-preview";
import { ensurePosterAmbient } from "@/lib/catalog-enrich";
import { previewFichaHref } from "@/lib/title-preview";
import type { Metadata } from "next";
import { FichaWatchedSection } from "@/components/FichaWatchedSection";
import {
  TitleActionsSkeleton,
  TitleProvidersSkeleton,
  TrailerSlotSkeleton,
} from "@/components/PageSkeletons";
import { RelinkTitleSheet } from "@/components/RelinkTitleSheet";
import { SeriesStatusPanel } from "@/components/SeriesStatusPanel";
import { metadataServicesConfigured } from "@/lib/metadata";
import {
  getAssignableLists,
  getRelatedTitles,
  getTitleById,
  getUserStreamingPlatforms,
} from "@/lib/queries";
import { FichaVisit } from "@/components/FichaVisit";
import { DiaryDayChip } from "@/components/ficha/DiaryDayChip";
import { fichaTrailing } from "@/components/ficha/FichaShare";
import { YaLaVisteSlots } from "@/components/ficha/vista/YaLaVisteSlots";
import { LosTuyos } from "@/components/ficha/vista/LosTuyos";
import { losTuyosOf } from "@/lib/ficha/los-tuyos";
import LoQueSigue from "@/components/ficha/vista/LoQueSigue";
import SiTeGusto from "@/components/ficha/vista/SiTeGusto";
import { loadGusto, loadSigue, ownTitleIds, sagaPartIds } from "@/lib/ficha-vista-sigue-store";
import { VistaSection } from "@/components/ficha/vista/VistaSection";
import { TuFuncion } from "@/components/ficha/vista/TuFuncion";
import { hasCritica, TuVsCritica } from "@/components/ficha/vista/TuVsCritica";
import { TrailerAlFinal } from "@/components/ficha/vista/TrailerAlFinal";
import { YaLosConocias } from "@/components/ficha/vista/YaLosConocias";
import { isYaLaViste } from "@/lib/ficha-vista";
import { FichaTopBar } from "@/components/ficha/FichaTopBar";
import { awardChipLabel } from "@/lib/awards";
import { imdbTitleUrl } from "@/lib/labels";
import { requireUserId } from "@/lib/session";
import { reviewCardVersion } from "@/lib/share-card-version";
import { sharePath } from "@/lib/share-token";
import { getPinnedTonightTitleId } from "@/lib/tonight-store";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { resolveTitleExtras, storedTitleExtras } from "@/lib/title-extras";
import { resolveTitlePeople } from "@/lib/title-people";
import { parseDiaryLog } from "@/lib/title-preview";
import { getCinemaRelease } from "@/lib/cine";
import { getWatchProvidersForTitle } from "@/lib/watch-providers-cache";
import { getFichaSaga } from "@/lib/saga/store";
import { SagaPillSlot, SagaSection } from "@/components/ficha/saga/SagaSection";
import TitleLoading from "./loading";
import {
  CinemaSlot,
  titleInWatchlist,
  TitleActionsBlock,
  TitleHeroBlock,
  TitleHeroFallback,
  TitleProvidersBlock,
  TitleRelatedBlock,
  TitlePeopleBlock,
  TitleSynopsisBlock,
  fichaTintStyle,
  getFichaTrailer,
  isSeriesTitle,
} from "./title-sections";

export const dynamic = "force-dynamic";

type TitlePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fecha?: string | string[]; destino?: string | string[] }>;
};

const buildFichaDescription = (
  title: NonNullable<Awaited<ReturnType<typeof getTitleById>>>,
) => {
  const kindLabel = title.kind === "SERIES" ? "Serie" : "Película";
  const lead = [title.year ? String(title.year) : null, kindLabel]
    .filter(Boolean)
    .join(" · ");
  const overview = title.overview?.trim();
  if (overview) {
    const short = overview.length > 140 ? `${overview.slice(0, 137)}…` : overview;
    return lead ? `${lead}. ${short}` : short;
  }
  return lead
    ? `${lead} en Filmia.`
    : "Ficha en Filmia, tu diario de películas y series.";
};

export const generateMetadata = async ({
  params,
}: TitlePageProps): Promise<Metadata> => {
  const { id } = await params;
  const title = await getTitleById(id);
  if (!title) {
    return {
      title: "Título",
      description: "Ficha en Filmia, tu diario de películas y series.",
    };
  }

  const description = buildFichaDescription(title);
  return {
    title: title.name,
    description,
    openGraph: {
      title: title.name,
      description,
      type: "website",
    },
  };
};

export default function TitleDetailPage({ params, searchParams }: TitlePageProps) {
  return (
    <Suspense fallback={<TitleLoading />}>
      <TitleDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const TuVsCriticaBlock = async ({
  title,
  scorePromise,
}: {
  title: NonNullable<Awaited<ReturnType<typeof getTitleById>>>;
  scorePromise: Promise<{
    imdbRating?: number | null;
    rtScore?: number | null;
    metascore?: number | null;
    awards?: string | null;
  } | null> | null;
}) => {
  const patch = (await scorePromise) ?? {};
  return (
    <TuVsCritica
      name={title.name}
      rating={title.rating}
      imdbRating={patch.imdbRating ?? title.imdbRating}
      imdbHref={imdbTitleUrl(title.imdbId)}
      rtScore={patch.rtScore ?? title.rtScore}
      metascore={patch.metascore ?? title.metascore}
      awardLabel={awardChipLabel(patch.awards ?? title.awards)}
    />
  );
};

const TitleDetail = async ({ params, searchParams }: TitlePageProps) => {
  const { id } = await params;
  const diaryLog = parseDiaryLog(await searchParams);
  const title = await getTitleById(id);

  if (!title) {
    // A shared list links films the viewer never saved by their catalog id.
    const film = await findCatalogById(id);
    if (film) {
      redirect(previewFichaHref(film.kind, film.tmdbId));
    }
    notFound();
  }

  // A row with no poster colour, or the old indigo reserve, takes its real one now (FIL-I93-1).
  title.posterAmbient = await ensurePosterAmbient({
    id: title.catalogId,
    posterPath: title.posterPath,
    posterAmbient: title.posterAmbient,
  });

  const extrasPromise = resolveTitleExtras(title);
  // A row Para ti made has its IMDb id but no score yet (FIL-61).
  const scorePromise = resolveMissingScore({
    id: title.catalogId,
    imdbId: title.imdbId,
    imdbRating: title.imdbRating,
    imdbVotes: title.imdbVotes,
    awards: title.awards,
    rtScore: title.rtScore,
    metascore: title.metascore,
  });
  const peoplePromise = resolveTitlePeople(title);
  const listsPromise = getAssignableLists();
  const platformsPromise = getUserStreamingPlatforms();
  const providersPromise = getWatchProvidersForTitle(title);
  const cinemaPromise = getCinemaRelease(title.catalogId);
  const pinnedPromise = title.watchedAt
    ? Promise.resolve(null)
    : requireUserId().then((userId) => getPinnedTonightTitleId(userId));
  const trailerPromise = getFichaTrailer({
    tmdbId: title.tmdbId,
    kind: title.kind,
    backdropPath: title.backdropPath,
    extrasPromise,
  });
  // Cine (FIL-I23-3): the theater chip in the hero, with «te avisamos» when the film is in Quiero ver.
  const cinema = (
    <CinemaSlot
      cinemaPromise={cinemaPromise}
      providersPromise={providersPromise}
      inWatchlist={titleInWatchlist(title)}
      titleName={title.name}
    />
  );
  // La saga (FIL-I77): one cached TMDB read shared by the pill and the section.
  const sagaPromise = getFichaSaga(title.tmdbId, title.kind);
  const saga = <SagaPillSlot sagaPromise={sagaPromise} />;
  const relatedPromise = getRelatedTitles(
    title.id,
    parseStoredTmdbGenres(title.tmdbGenres).map((genre) => genre.id),
  );

  // A watched film puts what is yours first and what is always the same last (FIL-I95).
  const yaLaViste = isYaLaViste(title);
  // One film, one card (FIL-145): the saga's parts live in its section, so the blocks after it skip
  // them, and each block skips what the one before it already shows.
  const sagaIdsPromise = sagaPromise.then(sagaPartIds, () => sagaPartIds(null));
  const siguePromise = yaLaViste
    ? loadSigue({ tmdbId: title.tmdbId, sagaPromise, peoplePromise, userIdPromise: requireUserId() })
    : Promise.resolve(null);
  const shownPromise = Promise.all([sagaIdsPromise, siguePromise]).then(
    ([sagaIds, sigue]) => new Set([...sagaIds, ...(sigue ? [sigue.entry.tmdbId] : [])]),
  );
  const gustoPromise = yaLaViste
    ? loadGusto({ tmdbId: title.tmdbId, shownPromise, userIdPromise: requireUserId() })
    : Promise.resolve([]);
  const shownTitleIdsPromise = Promise.all([requireUserId(), shownPromise, gustoPromise])
    .then(([userId, shown, gusto]) => ownTitleIds(userId, [...shown, ...gusto.map((film) => film.tmdbId)]))
    .catch(() => new Set<string>());
  const synopsis = (
    <Suspense fallback={null}>
      <TitleSynopsisBlock storedOverview={title.overview} extrasPromise={extrasPromise} />
    </Suspense>
  );
  const people = (
    <Suspense fallback={null}>
      <TitlePeopleBlock peoplePromise={peoplePromise} kind={title.kind} />
    </Suspense>
  );
  const providers = (
    <Suspense fallback={<TitleProvidersSkeleton />}>
      <TitleProvidersBlock
        providersPromise={providersPromise}
        platformsPromise={platformsPromise}
        cinemaPromise={cinemaPromise}
        titleName={title.name}
        watchIdsPromise={title.tmdbId ? titleWatchIds(title.kind, title.tmdbId) : undefined}
        kind={title.kind}
      />
    </Suspense>
  );

  return (
    <article className="ficha-page space-y-8" style={fichaTintStyle(title.posterAmbient)}>
      <FichaVisit titleId={title.id} name={title.name} />
      {/* Dirección A «Cartel»: hero, synopsis and actions share one grid (poster left on desktop). */}
      <section className={yaLaViste ? "ficha-head ficha-head-vista" : "ficha-head"} aria-label={title.name}>
        <FichaTopBar
          trailing={fichaTrailing(title, diaryLog ? <DiaryDayChip log={diaryLog} /> : undefined)}
        />
        <Suspense
          fallback={
            <TitleHeroFallback
              title={title}
              extras={storedTitleExtras(title)}
              imdbPending={scorePromise != null}
              cinema={cinema}
              saga={saga}
            />
          }
        >
          <TitleHeroBlock
            title={title}
            extrasPromise={extrasPromise}
            scorePromise={scorePromise}
            cinema={cinema}
            saga={saga}
          />
        </Suspense>
        <div className="ficha-body-a space-y-4">
          {yaLaViste ? null : synopsis}
          <Suspense fallback={<TitleActionsSkeleton />}>
            <TitleActionsBlock
              title={title}
              listsPromise={listsPromise}
              pinnedPromise={pinnedPromise}
              cinemaPromise={cinemaPromise}
              trailerPromise={yaLaViste ? undefined : trailerPromise}
              diaryLog={diaryLog}
            />
          </Suspense>
        </div>
      </section>

      {yaLaViste ? (
        <YaLaVisteSlots
          filled={{
            "tu-funcion": (
              <VistaSection id="tu-funcion">
              <TuFuncion
                titleId={title.id}
                titleName={title.name}
                watchedAt={title.watchedAt!}
                undated={title.watchedUndated}
                rating={title.rating}
                review={title.review}
                platform={title.platform}
                posterPath={title.posterPath}
                sharePath={sharePath("resena", title.id)}
                cardVersion={reviewCardVersion(title)}
              />
              </VistaSection>
            ),
            // No stored score and none on its way: the section is not drawn at all.
            "tu-contra-la-critica":
              scorePromise == null &&
              !hasCritica({
                imdbRating: title.imdbRating,
                rtScore: title.rtScore,
                metascore: title.metascore,
                awardLabel: awardChipLabel(title.awards),
              }) ? null : (
                <VistaSection id="tu-contra-la-critica">
                  <Suspense fallback={null}>
                    <TuVsCriticaBlock title={title} scorePromise={scorePromise} />
                  </Suspense>
                </VistaSection>
              ),
            "ya-los-conocias": (
              <YaLosConocias
                catalogId={title.catalogId}
                peoplePromise={peoplePromise}
                userIdPromise={requireUserId()}
              />
            ),
            "los-tuyos": (
              <LosTuyos rowsPromise={requireUserId().then((userId) => losTuyosOf(userId, title.catalogId))} />
            ),
            "lo-que-sigue": (
              <Suspense fallback={null}>
                <LoQueSigue siguePromise={siguePromise} userIdPromise={requireUserId()} />
              </Suspense>
            ),
            "si-te-gusto": (
              <Suspense fallback={null}>
                <SiTeGusto gustoPromise={gustoPromise} />
              </Suspense>
            ),
          }}
        />
      ) : null}

      {yaLaViste ? null : (
        <>
          {people}
          {providers}
        </>
      )}

      {isSeriesTitle(title) ? (
        <SeriesStatusPanel
          titleId={title.id}
          seriesStatus={title.seriesStatus}
          seriesSeason={title.seriesSeason}
          posterPath={title.posterPath}
        />
      ) : null}

      {/* A watched film has its entry in «Tu función»: here only series (FIL-145). */}
      {title.watchedAt && !yaLaViste ? (
        <FichaWatchedSection
          titleId={title.id}
          titleName={title.name}
          watchedAt={title.watchedAt}
          undated={title.watchedUndated}
          rating={title.rating}
          review={title.review}
          platform={title.platform}
          posterPath={title.posterPath}
          sharePath={sharePath("resena", title.id)}
          cardVersion={reviewCardVersion(title)}
        />
      ) : null}

      <SagaSection sagaPromise={sagaPromise} userIdPromise={requireUserId()} />

      <Suspense fallback={null}>
        <TitleRelatedBlock relatedPromise={relatedPromise} shownPromise={shownTitleIdsPromise} />
      </Suspense>

      {yaLaViste ? (
        <div className="space-y-8">
          <Suspense fallback={<TrailerSlotSkeleton className="mx-auto" />}>
            <TrailerAlFinal trailerPromise={trailerPromise} titleName={title.name} />
          </Suspense>
          {providers}
          {synopsis}
          {people}
        </div>
      ) : null}

      <RelinkTitleSheet
        titleId={title.id}
        titleName={title.year ? `${title.name} (${title.year})` : title.name}
        searchName={title.name}
        kind={title.kind}
        tmdbId={title.tmdbId}
        configuredTmdb={metadataServicesConfigured().tmdb}
      />
    </article>
  );
};
