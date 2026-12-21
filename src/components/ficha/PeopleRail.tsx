"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PeopleSheet } from "@/components/ficha/PeopleSheet";
import { PersonFaceCircle } from "@/components/ficha/PersonFace";
import { cn } from "@/lib/cn";
import { staggerStyle } from "@/lib/motion-style";
import { buildPersonSearchHref } from "@/lib/person-filmography";
import { railOverflows, type PeopleRailItem } from "@/lib/tmdb-people";
import { focusRing } from "@/lib/ui";

/**
 * «Reparto y equipo» in the Apple TV style (FIL-I79-1): Dirección · Fotografía ·
 * up to fourteen cast as large round faces with no card, the name under each and
 * the character (or the crew job, in accent) under it. A face without a TMDB photo
 * gets its initials in a circle of the same size, so the row never breaks. Each
 * face opens the person's filmography in that role (`/buscar?persona=…&rol=…`).
 *
 * When the faces do not all fit (FIL-I79-2), the title becomes «Reparto y equipo ›»
 * and opens a sheet with everyone, crew first.
 */
export const PeopleRail = ({ items }: { items: readonly PeopleRailItem[] }) => {
  const railRef = useRef<HTMLUListElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) {
      return;
    }
    const measure = () => setOverflows(railOverflows(rail.scrollWidth, rail.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) {
    return null;
  }

  return (
    <section className="ficha-panel relative space-y-3.5" aria-label="Reparto y equipo">
      {overflows ? (
        <h2 className="text-lg font-semibold tracking-tight text-paper sm:text-xl">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            className={cn(
              "people-rail-more group -mx-1 inline-flex items-center gap-1.5 rounded-lg px-1 transition-colors hover:text-accent",
              focusRing,
            )}
          >
            Reparto y equipo
            <svg
              viewBox="0 0 24 24"
              className="size-5 text-fog transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.25}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </h2>
      ) : (
        <h2 className="text-lg font-semibold tracking-tight text-paper sm:text-xl">Reparto y equipo</h2>
      )}
      <ul ref={railRef} className="rail rail-fade -mx-4 flex gap-4 overflow-x-auto px-4 pb-1.5 sm:mx-0 sm:gap-6 sm:px-0">
        {items.map((person, index) => (
          <li key={`${person.role}-${person.id}`} className="stagger-in shrink-0" style={staggerStyle(index)}>
            <Link
              href={buildPersonSearchHref({ personId: person.id, role: person.role, name: person.name })}
              aria-label={person.detail ? `${person.name}, ${person.detail}` : person.name}
              className={cn(
                "person-face press-scale group flex w-[5.25rem] flex-col items-center gap-2 rounded-2xl pt-1 text-center sm:w-[7rem]",
                focusRing,
              )}
            >
              <PersonFaceCircle
                name={person.name}
                profilePath={person.profilePath}
                className="size-[4.75rem] sm:size-[6.25rem]"
                sizes="(max-width: 640px) 76px, 100px"
                initialsClassName="text-xl sm:text-2xl"
              />
              <span className="line-clamp-2 text-[13px] font-medium leading-tight text-paper sm:text-sm">
                {person.name}
              </span>
              {person.detail ? (
                <span
                  className={cn(
                    "-mt-1.5 line-clamp-2 text-[11px] leading-snug sm:text-xs",
                    person.crew ? "text-accent" : "text-fog",
                  )}
                >
                  {person.detail}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
      {overflows ? <PeopleSheet open={open} onClose={() => setOpen(false)} items={items} /> : null}
    </section>
  );
};
