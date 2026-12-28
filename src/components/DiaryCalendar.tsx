"use client";

import Link from "next/link";
import { useState } from "react";
import { DayLogSheet } from "@/components/DayLogSheet";
import { DiaryEmpty } from "@/components/DiaryEmpty";
import { SharedPoster } from "@/components/SharedPoster";
import { PosterImage } from "@/components/PosterImage";
import type { DiaryCalendarTitle } from "@/components/diary-types";
import { cn } from "@/lib/cn";
import {
  WEEKDAY_LABELS_SHORT,
  formatMonthName,
  formatWatchedDate,
  getMonthGrid,
  groupTitlesByWatchedDay,
  isoDateToUtcNoon,
  titlesInMonth,
  todayDateInput,
} from "@/lib/dates";
import { dayCellOpensSheet, extraDayBadge } from "@/lib/diary-day";
import { staggerStyle, useLongPress } from "@/lib/motion";
import { focusRing } from "@/lib/ui";

export type { DiaryCalendarTitle };

type DiaryCalendarProps = {
  titles: DiaryCalendarTitle[];
  month: string;
  selectedDay: string | null;
  hasActiveFilters?: boolean;
  hasAnyTitles?: boolean;
  clearHref: string;
};

const DayCellPosters = ({ titles }: { titles: DiaryCalendarTitle[] }) => {
  const shown = titles.slice(0, 2);
  const badge = extraDayBadge(titles.length);

  return (
    <div className="absolute inset-0 overflow-hidden rounded-[8px]" aria-hidden="true">
      {shown.map((title, index) => (
        <SharedPoster
          key={title.id}
          titleId={title.id}
          className={cn(
            "absolute inset-0",
            index > 0 && "left-[28%] ring-1 ring-canvas/80",
          )}
        >
          <PosterImage
            name={title.name}
            posterPath={title.posterPath}
            ratio="fill"
            sizes="72px"
            className="h-full rounded-none"
          />
        </SharedPoster>
      ))}
      <div className="absolute inset-0 bg-gradient-to-t from-canvas-deep/80 via-transparent to-canvas-deep/20" />
      {badge ? (
        <span className="absolute right-0.5 bottom-1.5 z-10 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/95 px-1 text-[14px] leading-none font-semibold tabular-nums text-[#14181d] shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
          {badge}
        </span>
      ) : null}
    </div>
  );
};

export const DiaryCalendar = ({
  titles,
  month,
  selectedDay,
  hasActiveFilters = false,
  hasAnyTitles,
  clearHref,
}: DiaryCalendarProps) => {
  const today = todayDateInput();
  const cells = getMonthGrid(month);
  const byDay = groupTitlesByWatchedDay(titles);
  const monthTitles = titlesInMonth(titles, month);
  const diaryHasTitles = hasAnyTitles ?? titles.length > 0;
  const monthName = formatMonthName(month);
  const [sheetDay, setSheetDay] = useState<string | null>(null);
  const sheetTitles = sheetDay ? (byDay.get(sheetDay) ?? []) : [];

  return (
    <div className="space-y-4">
      {/* Above the month: under it the bar covered half of the message (01-18). */}
      {monthTitles.length === 0 ? (
        <DiaryEmpty month={month} hasActiveFilters={hasActiveFilters} hasAnyTitles={diaryHasTitles} clearHref={clearHref} />
      ) : null}
      <section
        className="vidrio-panel relative overflow-hidden p-2 sm:p-3"
        aria-label={`Calendario de ${monthName}`}
      >
        <div className="grid grid-cols-7 gap-1.5 px-0">
          {WEEKDAY_LABELS_SHORT.map((label) => (
            <p
              key={label}
              className="pb-1 text-center text-[14px] font-medium leading-5 text-mist"
            >
              {label}
            </p>
          ))}
        </div>

        <div className="diary-month grid grid-cols-7 gap-1.5 sm:gap-2">
          {cells.map((cell, index) => {
            const dayTitles = byDay.get(cell.isoDate) ?? [];
            return (
              <CalendarDayCell
                key={cell.isoDate}
                cell={cell}
                titles={dayTitles}
                today={today}
                selected={selectedDay === cell.isoDate || sheetDay === cell.isoDate}
                index={index}
                onOpenSheet={() => setSheetDay(cell.isoDate)}
              />
            );
          })}
        </div>
      </section>

      <DayLogSheet
        open={Boolean(sheetDay && sheetTitles.length > 1)}
        isoDate={sheetDay}
        titles={sheetTitles}
        onClose={() => setSheetDay(null)}
      />
    </div>
  );
};

const CalendarDayCell = ({
  cell,
  titles,
  today,
  selected,
  index,
  onOpenSheet,
}: {
  cell: { isoDate: string; day: number; inMonth: boolean };
  titles: DiaryCalendarTitle[];
  today: string;
  selected: boolean;
  index: number;
  onOpenSheet: () => void;
}) => {
  const hasEntries = titles.length > 0;
  const opensSheet = dayCellOpensSheet(titles.length);
  const isToday = cell.isoDate === today;
  const primary = titles[0];
  const emptyHref = `/buscar?fecha=${cell.isoDate}&destino=visto`;
  const titleHref = primary ? `/titulos/${primary.id}` : emptyHref;
  const longPress = useLongPress(() => {
    if (opensSheet) {
      onOpenSheet();
    }
  });

  const dateLabel = formatWatchedDate(isoDateToUtcNoon(cell.isoDate), "long");
  const countLabel =
    titles.length === 1 ? "1 título visto" : `${titles.length} títulos vistos`;
  const ariaLabel = [
    dateLabel,
    hasEntries ? countLabel : "sin títulos vistos",
    isToday ? "hoy" : null,
    opensSheet ? "abrir hoja del día" : null,
  ]
    .filter(Boolean)
    .join(", ");

  const cellClass = cn(
    "relative aspect-square w-full overflow-hidden rounded-[8px] border-0 p-0 press-scale stagger-in",
    focusRing,
    "calendar-cell",
    !cell.inMonth && "opacity-40",
    "diario-dia",
    isToday && "is-hoy",
    selected && "is-elegido",
  );

  const inner = (
    <>
      {hasEntries ? <DayCellPosters titles={titles} /> : null}
      <span
        className={cn(
          "absolute top-1 left-1 z-10 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[14px] font-medium leading-none tabular-nums",
          isToday
            ? "bg-white/95 font-bold text-[#14181d]"
            : hasEntries
              ? "bg-[rgb(10_12_15/0.78)] text-paper"
              : "text-mist",
        )}
      >
        {cell.day}
      </span>
      {opensSheet ? (
        <span
          className="absolute inset-x-0 bottom-0 z-10 flex justify-center pb-0.5"
          aria-hidden="true"
        >
          <span className="h-1 w-5 rounded-full bg-paper/70 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]" />
        </span>
      ) : null}
    </>
  );

  if (opensSheet) {
    return (
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={selected}
        aria-current={selected ? "date" : undefined}
        data-iso-date={cell.isoDate}
        data-opens-sheet="true"
        onClick={onOpenSheet}
        className={cellClass}
        style={staggerStyle(index, 50)}
        {...longPress}
      >
        {inner}
      </button>
    );
  }

  return (
    <Link
      href={hasEntries ? titleHref : emptyHref}
      aria-label={ariaLabel}
      aria-current={selected ? "date" : undefined}
      data-iso-date={cell.isoDate}
      className={cellClass}
      style={staggerStyle(index, 50)}
    >
      {inner}
    </Link>
  );
};

export { latestMonthWithEntries as currentAdjacentWithEntries } from "@/lib/dates";
