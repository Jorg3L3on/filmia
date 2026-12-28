import { mxToday } from "@/lib/cine-core";
import { shiftMonthParam } from "@/lib/dates";

/** The month it is in Mexico: the last one the diary goes to (FIL-148). */
export const currentDiaryMonth = (now = new Date()) => mxToday(now).slice(0, 7);

/** A month still to come, from an old link or a date saved by mistake, opens the current one. */
export const clampDiaryMonth = (month: string, now = new Date()) => {
  const current = currentDiaryMonth(now);
  return month > current ? current : month;
};

/** The month after, or null when it has not arrived. */
export const nextDiaryMonth = (month: string, now = new Date()) => {
  const next = shiftMonthParam(month, 1);
  return next > currentDiaryMonth(now) ? null : next;
};

export type DiaryEmptyCopy = { title: string; description: string; action: "filtros" | "buscar" };

/** Why a month has nothing to show: the filters, that month alone, or a diary with nothing yet. */
export const diaryEmptyCopy = ({
  monthName,
  hasActiveFilters,
  hasAnyTitles,
}: {
  monthName: string;
  hasActiveFilters: boolean;
  hasAnyTitles: boolean;
}): DiaryEmptyCopy => {
  if (hasActiveFilters) {
    return {
      title: `Nada en ${monthName} con esos filtros`,
      description: "Prueba otro mes, otra combinación o quita los filtros.",
      action: "filtros",
    };
  }
  if (hasAnyTitles) {
    return { title: `Nada visto en ${monthName}`, description: `¿Viste algo en ${monthName}? Regístralo aquí.`, action: "buscar" };
  }
  return { title: "Tu diario está vacío", description: "Registra lo que viste y aparecerá aquí.", action: "buscar" };
};
