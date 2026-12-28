import { Suspense } from "react";
import { notFound } from "next/navigation";
import { loadCineActions } from "@/app/cine/cine-data";
import { BestOfYearList, loadBestOfYear, SeenOfTop } from "@/components/cine/BestOfYear";
import { ImdbAttribution } from "@/components/ImdbAttribution";
import { CambioProvider } from "@/components/cine/Cambio";
import { YearSelector } from "@/components/cine/YearSelector";
import { CineActionsProvider } from "@/components/cine/CineActions";
import { CineHeader } from "@/components/cine/CineParts";
import { CineSkeleton } from "@/components/cine/CineSkeleton";
import { YourTopCard } from "@/components/cine/YourTopCard";
import { mxToday } from "@/lib/cine-core";
import { FIRST_TOP_YEAR } from "@/lib/cine-top";

export const dynamic = "force-dynamic";

type Params = { year: string };

const YEAR_PAGE = "/cine/mejor/{year}";

export const generateMetadata = async ({ params }: { params: Promise<Params> }) => ({
  title: `Lo mejor de ${(await params).year}`,
});

export default async function BestOfYearPage({ params }: { params: Promise<Params> }) {
  const year = Number((await params).year);
  if (!Number.isInteger(year) || year < FIRST_TOP_YEAR || year > Number(mxToday().slice(0, 4))) {
    notFound();
  }
  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <CineHeader title={`Lo mejor de ${year}`} subtitle="Según la nota y los votos de IMDb" backHref="/cine" />
      <Suspense fallback={<CineSkeleton sections={1} header={false} />}>
        <BestOfYearBody year={year} />
      </Suspense>
    </div>
  );
}

const BestOfYearBody = async ({ year }: { year: number }) => {
  const actions = await loadCineActions();
  const data = await loadBestOfYear(actions.userId, year);
  const seen = data.top.filter((film) => data.watchedIds.has(film.catalogId)).length;

  return (
    <CineActionsProvider
      existing={actions.existing}
      lists={actions.lists}
      memberships={actions.memberships}
      pinnedTitleId={actions.pinnedTitleId}
    >
      <CambioProvider value={String(year)} className="space-y-6">
        <YearSelector year={year} today={data.today} hrefTemplate={YEAR_PAGE} />
        <div data-cambia className="space-y-6">
        {data.top.length > 0 ? <SeenOfTop seen={seen} total={data.top.length} /> : null}
        <BestOfYearList hrefTemplate={YEAR_PAGE} year={year} top={data.top} watchedIds={data.watchedIds} pending={data.pending} pendingDay={data.pendingDay} attribution={false} />
        <YourTopCard year={year} top={data.yours} tops={data.tops} watched={data.watched} past={data.past} topHref={data.top.length > 0 ? `#top-${year}` : null} />
        {data.top.length > 0 ? <ImdbAttribution /> : null}
        </div>
      </CambioProvider>
    </CineActionsProvider>
  );
};
