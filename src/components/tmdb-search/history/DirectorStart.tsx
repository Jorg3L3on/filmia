"use client";

import { EmptyState } from "@/components/EmptyState";
import { FavoriteDirectors } from "@/components/tmdb-search/BuscarStart";
import { PeopleRow } from "@/components/tmdb-search/history/PeopleRow";
import type { StartDirector } from "@/lib/buscar-start";
import type { BuscarHistory } from "@/lib/history/types";

/** Buscar's start in director mode: «Personas que viste» (directors only, FIL-I81-3) and favourite directors. */
export const DirectorStart = ({
  directors,
  history,
  showHistory,
}: {
  directors: StartDirector[];
  history?: BuscarHistory;
  showHistory: boolean;
}) => {
  const people = showHistory ? (history?.people ?? []) : [];
  const hasDirectors = people.some((person) => person.role === "director");
  if (directors.length === 0 && !hasDirectors) {
    return (
      <EmptyState
        variant="buscar"
        title="Busca un director"
        description="Escribe su nombre y verás su filmografía, de lo más reciente a lo primero."
      />
    );
  }
  return (
    <div className="space-y-8">
      {hasDirectors ? <PeopleRow people={people} directorsOnly /> : null}
      {directors.length > 0 ? <FavoriteDirectors directors={directors} /> : null}
    </div>
  );
};
