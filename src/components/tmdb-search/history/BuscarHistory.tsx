"use client";

import { RecentFichasRow } from "@/components/tmdb-search/history/RecentFichasRow";
import { RecentPeopleRow } from "@/components/tmdb-search/history/RecentPeopleRow";
import { RecentWatchedRow } from "@/components/tmdb-search/history/RecentWatchedRow";
import { hasBuscarHistory, type BuscarHistory as BuscarHistoryData } from "@/lib/buscar-history/types";

/**
 * «Tu historial» on top of Buscar's start rows (FIL-IDEA44): Abriste hace poco, Personas que viste
 * (faces in the middle so two poster rows never touch) and Lo último que viste. Nothing at all
 * when the three are empty; each row hides itself when it has nothing.
 */
export const BuscarHistory = ({ history }: { history: BuscarHistoryData }) => {
  if (!hasBuscarHistory(history)) {
    return null;
  }
  return (
    <div id="buscar-historial" className="space-y-8">
      <RecentFichasRow fichas={history.fichas} />
      <RecentPeopleRow people={history.people} />
      <RecentWatchedRow watched={history.watched} />
    </div>
  );
};
