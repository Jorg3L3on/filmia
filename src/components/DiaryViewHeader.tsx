import { DeckViewToggle, type DeckViewMode } from "@/components/DeckViewToggle";
import { DiaryMonthNav } from "@/components/DiaryMonthNav";
import { DIARY_VIEW_MODES, HISTORIAL_DEFAULT_VIEW } from "@/lib/diary-view";
import { currentDiaryMonth } from "@/lib/diary-month";
import type { CatalogKindFilter, CatalogSort } from "@/lib/catalog-href";
import type { Platform } from "@/db";
import type { SeriesStatusFilter } from "@/lib/series";

type DiaryViewHeaderProps = {
  /** Route that owns the month navigation (Tu diario lives at /diario). */
  pathname?: string;
  month: string;
  view: DeckViewMode;
  hrefFor: (mode: DeckViewMode) => string;
  countLabel?: string;
  minePlatforms?: boolean;
  seriesStatus?: SeriesStatusFilter;
  kind?: CatalogKindFilter;
  platforms?: Platform[];
  sort?: CatalogSort | null;
};

/** The month between its arrows; under it, how much it has and the view switch (FIL-I44-10). */
export const DiaryViewHeader = ({
  pathname = "/diario",
  month,
  view,
  hrefFor,
  countLabel,
  minePlatforms = false,
  seriesStatus,
  kind,
  platforms,
  sort,
}: DiaryViewHeaderProps) => (
  <DiaryMonthNav
    pathname={pathname}
    month={month}
    lastMonth={currentDiaryMonth()}
    query={{ minePlatforms, seriesStatus, defaultView: HISTORIAL_DEFAULT_VIEW, view, kind, platforms, sort }}
    countLabel={countLabel}
  >
    <DeckViewToggle mode={view} hrefFor={hrefFor} modes={DIARY_VIEW_MODES} variant="icons" />
  </DiaryMonthNav>
);
