import { Suspense } from "react";
import { titleWatchIds } from "@/lib/watch-ids";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { FichaVisit } from "@/components/FichaVisit";
import { DiaryDayChip } from "@/components/ficha/DiaryDayChip";
import { fichaTrailing } from "@/components/ficha/FichaShare";
import { FichaTopBar } from "@/components/ficha/FichaTopBar";
import { TitleActionsSkeleton, TitleProvidersSkeleton } from "@/components/PageSkeletons";
import type { FichaTrailer } from "@/components/ficha/TrailerButton";
import { TitleFichaActions } from "@/components/TitleFichaActions";
import { TitleHero } from "@/components/TitleHero";
import { TitleSynopsis } from "@/components/TitleSynopsis";
import type { ReactNode } from "react";
import type { CatalogRow } from "@/db";
import { ensurePosterAmbient } from "@/lib/catalog-enrich";
import { fichaAffinity } from "@/lib/affinity-store";
import type { TmdbTitleExtras } from "@/lib/tmdb";
import {
  getOwnedTitleIdByTmdb,
  previewNeedsLookup,
  previewTitleFromCatalog,
  resolvePreviewCatalog,
  resolvePreviewMetadata,
  withPreviewMetadata,
  type PreviewTitle,
} from "@/lib/catalog-preview";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { getAssignableLists, getRelatedTitles, getUserStreamingPlatforms } from "@/lib/queries";
import { requireUserId } from "@/lib/session";
import { resolveTitleExtras } from "@/lib/title-extras";
import { resolveTitlePeople } from "@/lib/title-people";
import {
  kindFromSlug,
  ownedFichaHref,
  parseDiaryLog,
  parseTmdbIdParam,
  type DiaryLog,
} from "@/lib/title-preview";
import { getCinemaRelease } from "@/lib/cine";
import { isPrerelease, mxToday } from "@/lib/cine-core";
import { getWatchProvidersForTitle } from "@/lib/watch-providers-cache";
import { getFichaSaga } from "@/lib/saga/store";
import { SagaPillSlot, SagaSection } from "@/components/ficha/saga/SagaSection";
import {
  AffinitySlot,
  affinityRowOf,
  fichaTintStyle,
  CinemaSlot,
  heroProps,
  TitlePeopleBlock,
  TitleProvidersBlock,
  TitleRelatedBlock,
  getFichaTrailer,
} from "../../../[id]/title-sections";
import TitleLoading from "./loading";

export const dynamic = "force-dynamic";

/** Sent by Next with every Server Action request (`app-router-headers`). */
const SERVER_ACTION_HEADER = "next-action";

type PreviewParams = { kind: string; tmdbId: string };

type PreviewPageProps = {
  params: Promise<PreviewParams>;
  searchParams: Promise<{ fecha?: string | string[]; destino?: string | string[] }>;
};

const parseParams = ({ kind: kindSlug, tmdbId: rawId }: PreviewParams) => {
  const kind = kindFromSlug(kindSlug);
  const tmdbId = parseTmdbIdParam(rawId);
  return kind && tmdbId ? { kind, tmdbId } : null;
};

export const generateMetadata = async ({ params }: PreviewPageProps): Promise<Metadata> => {
  const parsed = parseParams(await params);
  const row = parsed ? await resolvePreviewCatalog(parsed.tmdbId, parsed.kind) : null;
  if (!row) {
    return { title: "Título", description: "Ficha en Filmia, tu diario de películas y series." };
  }
  const lead = [row.year ? String(row.year) : null, row.kind === "SERIES" ? "Serie" : "Película"]
    .filter(Boolean)
    .join(" · ");
  return { title: row.name, description: `${lead} en Filmia.` };
};

/**
 * Ficha preview (FIL-I8): a film you do not have yet, by TMDB id. Same «Cartel»
 * as `/titulos/[id]`, nothing personal, and no Title until an action creates
 * it. A film you already have goes straight to your own ficha.
 */
export default async function TitlePreviewPage({ params, searchParams }: PreviewPageProps) {
  const parsed = parseParams(await params);
  if (!parsed) {
    notFound();
  }
  const diaryLog = parseDiaryLog(await searchParams);
  const userId = await requireUserId();
  const ownedId = await getOwnedTitleIdByTmdb(userId, parsed.tmdbId, parsed.kind);
  // A visit to a film you have goes to your ficha. The re-render after this
  // ficha's own action (it just created the Title) stays put: redirecting there
  // swapped the whole page under the button (FIL-I30-5).
  if (ownedId && !(await headers()).has(SERVER_ACTION_HEADER)) {
    redirect(ownedFichaHref(ownedId, diaryLog));
  }

  return (
    <Suspense fallback={<TitleLoading />}>
      <TitlePreview tmdbId={parsed.tmdbId} kind={parsed.kind} diaryLog={diaryLog} userId={userId} />
    </Suspense>
  );
}

const TitlePreview = async ({
  tmdbId,
  kind,
  diaryLog,
  userId,
}: {
  tmdbId: number;
  kind: CatalogRow["kind"];
  diaryLog: DiaryLog | null;
  userId: string;
}) => {
  const row = await resolvePreviewCatalog(tmdbId, kind);
  if (!row) {
    notFound();
  }

  const title = previewTitleFromCatalog(row);
  // A row with no poster colour, or the old indigo reserve, takes its real one now (FIL-I93-1).
  title.posterAmbient = await ensurePosterAmbient({
    id: row.id,
    posterPath: title.posterPath,
    posterAmbient: title.posterAmbient,
  });
  const posterKey = `tmdb-${kind}-${tmdbId}`;
  const pending = previewNeedsLookup(row);
  // TMDB (cached, fast) for backdrop and synopsis; TMDB + OMDb for the chips.
  const extrasPromise = resolveTitleExtras(title);
  const fullPromise = resolvePreviewMetadata(row).then((metadata) => withPreviewMetadata(title, metadata));
  const listsPromise = getAssignableLists();
  const peoplePromise = resolveTitlePeople(title);
  const providersPromise = getWatchProvidersForTitle(title);
  const cinemaPromise = getCinemaRelease(title.catalogId);
  const platformsPromise = getUserStreamingPlatforms();
  // «Para ti» (FIL-I9) once the row has its genres, keywords and people (same lookup as the chips).
  const affinity = (
    <AffinitySlot
      promise={fullPromise.then((full) => fichaAffinity(userId, affinityRowOf(full)))}
      titleName={title.name}
    />
  );
  const trailerPromise = getFichaTrailer({
    tmdbId,
    kind,
    backdropPath: title.backdropPath,
    extrasPromise,
  });
  // Cine (FIL-I23-3): a preview is never in Quiero ver (an owned film redirects to its ficha).
  const cinema = <CinemaSlot cinemaPromise={cinemaPromise} providersPromise={providersPromise} inWatchlist={false} titleName={title.name} />;
  // La saga (FIL-I77): one cached TMDB read shared by the pill and the section.
  const sagaPromise = getFichaSaga(tmdbId, kind);
  const saga = <SagaPillSlot sagaPromise={sagaPromise} />;
  const relatedPromise = fullPromise.then((full) =>
    getRelatedTitles("", parseStoredTmdbGenres(full.tmdbGenres).map((genre) => genre.id)),
  );

  return (
    <article className="ficha-page space-y-8" style={fichaTintStyle(title.posterAmbient)}>
      <FichaVisit
        titleId={null}
        name={title.name}
        preview={{ kind: row.kind, tmdbId: row.tmdbId, name: title.name, posterPath: title.posterPath, year: title.year }}
      />
      <section className="ficha-head" aria-label={title.name}>
        <FichaTopBar
          trailing={fichaTrailing(row.id, title.name, title.year, diaryLog ? <DiaryDayChip log={diaryLog} /> : undefined)}
        />
        <Suspense fallback={<TitleHero {...heroProps(title, null, { posterKey, imdbPending: pending, affinity, cinema, saga })} />}>
          <PreviewHero
            title={title}
            extrasPromise={extrasPromise}
            fullPromise={fullPromise}
            posterKey={posterKey}
            pending={pending}
            affinity={affinity}
            cinema={cinema}
            saga={saga}
          />
        </Suspense>
        <div className="ficha-body-a space-y-4">
          {title.overview?.trim() ? (
            <TitleSynopsis text={title.overview} />
          ) : (
            <Suspense fallback={null}>
              <PreviewSynopsis extrasPromise={extrasPromise} />
            </Suspense>
          )}
          <Suspense fallback={<TitleActionsSkeleton />}>
            <PreviewActions
              title={title}
              listsPromise={listsPromise}
              cinemaPromise={cinemaPromise}
              trailerPromise={trailerPromise}
              diaryLog={diaryLog}
            />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={null}>
        <TitlePeopleBlock peoplePromise={peoplePromise} kind={title.kind} />
      </Suspense>

      <Suspense fallback={<TitleProvidersSkeleton />}>
        <TitleProvidersBlock
          providersPromise={providersPromise}
          platformsPromise={platformsPromise}
          cinemaPromise={cinemaPromise}
          titleName={title.name}
          watchIdsPromise={tmdbId ? titleWatchIds(kind, tmdbId) : undefined}
          kind={kind}
        />
      </Suspense>

      <SagaSection sagaPromise={sagaPromise} userIdPromise={Promise.resolve(userId)} />

      <Suspense fallback={null}>
        <TitleRelatedBlock relatedPromise={relatedPromise} />
      </Suspense>
    </article>
  );
};

/** Two steps: the backdrop as soon as TMDB answers, the IMDb and award chips once OMDb does. */
const PreviewHero = async ({
  title,
  extrasPromise,
  fullPromise,
  posterKey,
  pending,
  affinity,
  cinema,
  saga,
}: {
  title: PreviewTitle;
  extrasPromise: Promise<TmdbTitleExtras>;
  fullPromise: Promise<PreviewTitle>;
  posterKey: string;
  pending: boolean;
  affinity: ReactNode;
  cinema: ReactNode;
  saga: ReactNode;
}) => {
  const extras = await extrasPromise;
  return (
    <Suspense
      fallback={<TitleHero {...heroProps(title, extras, { posterKey, imdbPending: pending, affinity, cinema, saga })} />}
    >
      <PreviewHeroFull
        extras={extras}
        fullPromise={fullPromise}
        posterKey={posterKey}
        affinity={affinity}
        cinema={cinema}
        saga={saga}
      />
    </Suspense>
  );
};

const PreviewHeroFull = async ({
  extras,
  fullPromise,
  posterKey,
  affinity,
  cinema,
  saga,
}: {
  extras: TmdbTitleExtras;
  fullPromise: Promise<PreviewTitle>;
  posterKey: string;
  affinity: ReactNode;
  cinema: ReactNode;
  saga: ReactNode;
}) => <TitleHero {...heroProps(await fullPromise, extras, { posterKey, affinity, cinema, saga })} />;

const PreviewSynopsis = async ({ extrasPromise }: { extrasPromise: Promise<TmdbTitleExtras> }) => (
  <TitleSynopsis text={(await extrasPromise).overview ?? null} />
);

const PreviewActions = async ({
  title,
  listsPromise,
  cinemaPromise,
  trailerPromise,
  diaryLog,
}: {
  title: PreviewTitle;
  listsPromise: ReturnType<typeof getAssignableLists>;
  cinemaPromise: ReturnType<typeof getCinemaRelease>;
  trailerPromise: Promise<FichaTrailer | null>;
  diaryLog: DiaryLog | null;
}) => {
  const [lists, cinema, trailer] = await Promise.all([listsPromise, cinemaPromise, trailerPromise]);
  return (
    <TitleFichaActions
      titleId={null}
      snapshot={{
        tmdbId: title.tmdbId,
        kind: title.kind,
        name: title.name,
        originalName: title.originalName,
        year: title.year,
        posterPath: title.posterPath,
      }}
      diaryLog={diaryLog}
      titleName={title.name}
      watched={false}
      watchedAt={null}
      inWatchlist={false}
      listCount={0}
      rating={null}
      review={null}
      platform={null}
      pinnedTonight={false}
      prerelease={isPrerelease(cinema, mxToday())}
      trailer={trailer}
      previewLists={lists}
    />
  );
};
