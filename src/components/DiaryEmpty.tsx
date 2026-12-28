import { Button } from "@/components/Button";
import { formatMonthName } from "@/lib/dates";
import { diaryEmptyCopy } from "@/lib/diary-month";

/**
 * A month with nothing to show, the same words in the four views (01-3). Short, so its button
 * stays above the bottom bar on a small phone (01-18).
 */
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
    <div className="vidrio-panel flex flex-col items-center px-5 py-5 text-center" data-diario="vacio">
      <p className="text-balance font-serif text-2xl leading-tight text-paper">{copy.title}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-fog">{copy.description}</p>
      <Button href={copy.action === "filtros" ? clearHref : `/buscar?fecha=${month}-01&destino=visto`} className="mt-4">
        {copy.action === "filtros" ? "Quitar filtros" : "Buscar título"}
      </Button>
    </div>
  );
};
