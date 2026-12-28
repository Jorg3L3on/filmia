"use client";

import { useEffect, useState } from "react";
import { searchPeople } from "@/app/actions/metadata";
import type { PersonHit } from "@/lib/person-filmography";
import { foldSearchText, MIN_WINNER_QUERY_LENGTH } from "@/lib/search-match";

const NOBODY: PersonHit[] = [];

/**
 * The people whose name holds what was typed, for the «Personas» row under the titles of
 * «Todos» (FIL-I98). One call per settled search; a failure just leaves the row out.
 * `shownAboveId`: a person the page already shows (the director suggestion).
 */
export const useSearchPeopleRow = (query: string, enabled: boolean, shownAboveId?: number): PersonHit[] => {
  const [found, setFound] = useState<{ query: string; people: PersonHit[] } | null>(null);
  const trimmed = query.trim();
  const wanted = enabled && trimmed.length >= MIN_WINNER_QUERY_LENGTH;

  useEffect(() => {
    if (!wanted) {
      return;
    }
    let cancelled = false;
    searchPeople(trimmed)
      .then(({ people }) => {
        if (!cancelled) {
          const typed = foldSearchText(trimmed);
          setFound({ query: trimmed, people: people.filter((person) => foldSearchText(person.name).includes(typed)) });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [trimmed, wanted]);

  if (!wanted || found?.query !== trimmed) {
    return NOBODY;
  }
  // The director suggested on top of the results is not repeated in the row.
  return shownAboveId === undefined ? found.people : found.people.filter((person) => person.id !== shownAboveId);
};
