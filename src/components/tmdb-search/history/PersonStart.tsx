"use client";

import { EmptyState } from "@/components/EmptyState";
import { FavoriteDirectors } from "@/components/tmdb-search/BuscarStart";
import { PeopleRow } from "@/components/tmdb-search/history/PeopleRow";
import type { StartDirector } from "@/lib/buscar-start";
import type { BuscarHistory } from "@/lib/history/types";
import type { PersonSearchContext } from "@/lib/person-filmography";

/** Buscar's start under the «Persona» chip (FIL-131): «Personas que viste» (FIL-I81-3) and favourite directors. */
export const PersonStart = ({
  directors,
  history,
  showHistory,
  search,
}: {
  directors: StartDirector[];
  history?: BuscarHistory;
  showHistory: boolean;
  search?: PersonSearchContext;
}) => {
  const people = showHistory ? (history?.people ?? []) : [];
  if (directors.length === 0 && people.length === 0) {
    return (
      <EmptyState
        variant="buscar"
        title="Busca a una persona"
        description="Escribe el nombre de quien actúa, dirige, escribe o fotografía y verás su filmografía, de lo más reciente a lo primero."
      />
    );
  }
  return (
    <div className="space-y-8">
      {people.length > 0 ? <PeopleRow people={people} search={search} /> : null}
      {directors.length > 0 ? <FavoriteDirectors directors={directors} search={search} /> : null}
    </div>
  );
};
