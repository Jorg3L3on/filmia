import { EmptyState } from "@/components/EmptyState";
import { formatMonthName } from "@/lib/dates";
import { diaryEmptyCopy } from "@/lib/diary-month";

/** A month with nothing to show, the same words in the four views (01-3). */
export const DiaryEmpty = ({
  month,
  hasActiveFilters,
  hasAnyTitles,
  clearHref,
}: {
  month: string;
  hasActiveFilters: boolean;
  hasAnyTitles: boolean;
  clearHref: string;
}) => {
  const copy = diaryEmptyCopy({ monthName: formatMonthName(month), hasActiveFilters, hasAnyTitles });
  return (
    <EmptyState
      variant="historial"
      compact
      title={copy.title}
      description={copy.description}
      actionHref={copy.action === "filtros" ? clearHref : `/buscar?fecha=${month}-01&destino=visto`}
      actionLabel={copy.action === "filtros" ? "Quitar filtros" : "Buscar título"}
    />
  );
};
