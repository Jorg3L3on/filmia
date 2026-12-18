"use client";

import { OpenedFichasRow } from "@/components/tmdb-search/history/OpenedFichasRow";
import { PeopleRow } from "@/components/tmdb-search/history/PeopleRow";
import { HistoryEmptyCard } from "@/components/tmdb-search/history/HistoryEmptyCard";
import { WatchedRow } from "@/components/tmdb-search/history/WatchedRow";
import { hasBuscarHistory, type BuscarHistory as BuscarHistoryData } from "@/lib/history/types";

/**
 * «Tu historial» on top of Buscar's start rows (FIL-IDEA44): Abriste hace poco, Personas que viste
 * (faces in the middle so two poster rows never touch) and Lo último que viste. When the three are
 * empty it hands over to the new-account card (nothing yet in the skeleton); each row hides itself
 * when it has nothing.
 */
export const BuscarHistory = ({ history }: { history: BuscarHistoryData }) => {
  if (!hasBuscarHistory(history)) {
    return <HistoryEmptyCard />;
  }
  return (
    <div id="buscar-historial" className="space-y-8">
      <OpenedFichasRow fichas={history.fichas} />
      <PeopleRow people={history.people} />
      <WatchedRow watched={history.watched} />
    </div>
  );
};
