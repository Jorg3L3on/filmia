"use client";

import Link from "next/link";
import { useId } from "react";
import { CloseDisc } from "@/components/ficha/CloseDisc";
import { PersonFaceCircle } from "@/components/ficha/PersonFace";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import { buildPersonSearchHref } from "@/lib/person-filmography";
import { peopleSheetGroups, type PeopleRailItem } from "@/lib/tmdb-people";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { eyebrowClass, focusRing } from "@/lib/ui";

/**
 * Everyone stored for the title (FIL-I79-2), opened from «Reparto y equipo ›»:
 * Equipo first, then Reparto in billing order. Each row opens the person's
 * filmography; the sheet closes with its button, the overlay, Escape or a drag down.
 */
export const PeopleSheet = ({
  open,
  onClose,
  items,
}: {
  open: boolean;
  onClose: () => void;
  items: readonly PeopleRailItem[];
}) => {
  const titleId = useId();
  const { crew, cast } = peopleSheetGroups(items);

  return (
    <Sheet open={open} onClose={onClose} labelledBy={titleId} align="bottom" panelClassName="sm:mb-8">
      <div className="flex flex-col items-center px-5 pt-3">
        <SheetHandle />
        <div className="flex w-full items-center justify-between gap-3 pt-1">
          <h2 id={titleId} className={sectionTitleClass}>
            Reparto y equipo
          </h2>
          <CloseDisc onClick={onClose} />
        </div>
      </div>
      <div data-no-sheet-drag className="people-sheet-list min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-2">
        <PeopleGroup title="Equipo" people={crew} onPick={onClose} />
        <PeopleGroup title="Reparto" people={cast} onPick={onClose} />
      </div>
    </Sheet>
  );
};

const PeopleGroup = ({
  title,
  people,
  onPick,
}: {
  title: string;
  people: readonly PeopleRailItem[];
  onPick: () => void;
}) => {
  if (people.length === 0) {
    return null;
  }
  return (
    <section className="pb-3" aria-label={title}>
      <h3 className={cn(eyebrowClass, "px-2 pb-1.5")}>{title}</h3>
      <ul className="flex flex-col">
        {people.map((person) => (
          <li key={`${person.role}-${person.id}`}>
            <Link
              href={buildPersonSearchHref({ personId: person.id, role: person.role, name: person.name })}
              onClick={onPick}
              aria-label={person.detail ? `${person.name}, ${person.detail}` : person.name}
              className={cn(
                "person-face flex items-center gap-3.5 rounded-2xl px-2 py-2 transition-colors hover:bg-white/5",
                focusRing,
              )}
            >
              <PersonFaceCircle
                name={person.name}
                profilePath={person.profilePath}
                className="size-12"
                sizes="48px"
                initialsClassName="text-sm"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-paper">{person.name}</span>
                {person.detail ? (
                  <span className="block truncate text-sm text-fog">
                    {person.detail}
                  </span>
                ) : null}
              </span>
              <span aria-hidden className="text-fog">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};
