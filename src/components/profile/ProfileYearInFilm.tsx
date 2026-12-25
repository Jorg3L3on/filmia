import { YearInFilmCard, MonthInFilmCard } from "@/components/profile/YearInFilmCards";
import { todayDateInput } from "@/lib/dates";
import { requireUserId } from "@/lib/session";
import { monthInFilm, previousMonth, yearInFilm } from "@/lib/year-in-film";
import { loadFilmEntries } from "@/lib/year-in-film-store";

/**
 * Perfil «Tu año en cine» and «Tu mes en cine» (FIL-I46-5): read from the diary since January 1
 * (or the start of last month, in January), computed with the diary's own day rule.
 */
export const ProfileYearInFilm = async () => {
  const userId = await requireUserId();
  const today = todayDateInput();
  const year = Number(today.slice(0, 4));
  const lastMonth = previousMonth(today);
  const since = new Date(Date.UTC(Math.min(year, Number(lastMonth.slice(0, 4))), lastMonth.startsWith(`${year}-`) ? 0 : 11, 1));
  const entries = await loadFilmEntries(userId, since);
  const month = monthInFilm(entries, lastMonth);
  return (
    <div className="space-y-7">
      <YearInFilmCard stats={yearInFilm(entries, year)} />
      {month ? <MonthInFilmCard month={month} /> : null}
    </div>
  );
};
