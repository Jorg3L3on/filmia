"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { removeOpenedPeople, restoreOpenedPeople } from "@/app/actions/history-people";
import { captionClass, rowActionClass, rowTitleClass, smallDiscClass, subcaptionClass } from "@/components/tmdb-search/estilos";
import { actionErrorMessage } from "@/lib/action-answer";
import type { RecentPerson } from "@/lib/history/types";
import { cn } from "@/lib/cn";
import { staggerStyle } from "@/lib/motion";
import { buildPersonSearchHref, isPersonRole, type PersonSearchContext } from "@/lib/person-filmography";
import { tmdbProfileUrl } from "@/lib/tmdb-images";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

/** Newest first, as the server sends them; a restored person finds its place again. */
const byOpenedAt = (a: RecentPerson, b: RecentPerson) => b.openedAt.localeCompare(a.openedAt);

const Face = ({ person, priority }: { person: RecentPerson; priority: boolean }) => {
  const src = tmdbProfileUrl(person.profilePath);
  return (
    <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-chrome ring-1 ring-white/15 shadow-[0_12px_26px_-14px_rgb(0_0_0/0.9)] transition-[box-shadow] duration-[var(--duration-hover)] ease-[var(--ease-out)] group-hover:ring-white/50">
      {src ? (
        <Image src={src} alt="" fill sizes="64px" className="object-cover" unoptimized priority={priority} />
      ) : (
        <span className="font-serif text-xl text-paper/80">{initialsOf(person.name)}</span>
      )}
    </span>
  );
};

/**
 * «Personas que viste» (FIL-I81-3): the last 15 people whose page was opened, a round face with
 * their role («Dirección», «Actriz», «Guion»…); a tap opens their page in that role. ✕ forgets one,
 * «Borrar» the row, both with «Deshacer».
 */
export const PeopleRow = ({ people, search }: { people: RecentPerson[]; search?: PersonSearchContext }) => {
  const [shown, setShown] = useState(people);
  const [from, setFrom] = useState(people);
  const [, startTransition] = useTransition();
  // A fresh load from the server (back to Buscar) replaces what was hidden here.
  if (from !== people) {
    setFrom(people);
    setShown(people);
  }

  const visible = shown;
  if (visible.length === 0) {
    return null;
  }

  const showAgain = (back: RecentPerson[]) =>
    setShown((current) =>
      [...current.filter((person) => !back.some((gone) => gone.tmdbPersonId === person.tmdbPersonId)), ...back].sort(byOpenedAt),
    );

  const stillThere = (back: RecentPerson[], caught: unknown) => {
    showAgain(back);
    showActionError({ title: TOAST_COPY.couldNotRemove, description: actionErrorMessage(caught) });
  };

  const undoable = (removed: RecentPerson[], title: string) => {
    showToast({
      key: "historial-personas",
      title,
      action: {
        label: "Deshacer",
        onClick: () => {
          showAgain(removed);
          startTransition(async () => {
            await restoreOpenedPeople(removed).catch((caught: unknown) => {
              setShown((current) => current.filter((person) => !removed.some((gone) => gone.tmdbPersonId === person.tmdbPersonId)));
              showActionError({ title: TOAST_COPY.couldNotUndo, description: actionErrorMessage(caught) });
            });
          });
        },
      },
    });
  };

  const forget = (person: RecentPerson) => {
    setShown((current) => current.filter((other) => other.tmdbPersonId !== person.tmdbPersonId));
    startTransition(async () => {
      try {
        await removeOpenedPeople({ ids: [person.tmdbPersonId] });
        undoable([person], `Quitaste a ${person.name}`);
      } catch (caught) {
        stillThere([person], caught);
      }
    });
  };

  const clearAll = () => {
    const cleared = visible;
    setShown((current) => current.filter((person) => !cleared.includes(person)));
    startTransition(async () => {
      // The server answers every row it removed (also the older ones past the 15): Deshacer brings all back.
      try {
        const removed = await removeOpenedPeople();
        undoable(removed.length > 0 ? removed : cleared, "Borraste las personas que viste");
      } catch (caught) {
        stillThere(cleared, caught);
      }
    });
  };

  return (
    <section data-history="personas" id="buscar-historial-personas" aria-labelledby="buscar-historial-personas-titulo" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 id="buscar-historial-personas-titulo" className={rowTitleClass}>
          Personas que viste
        </h2>
        <button
          type="button"
          onClick={clearAll}
          className={rowActionClass}
        >
          Borrar
        </button>
      </div>
      <ul className="rail rail-fade -mx-4 -mt-1 flex gap-1 overflow-x-auto px-4 pt-2 pb-1 sm:mx-0 sm:px-0">
        {visible.map((person, index) => (
          <li key={person.tmdbPersonId} className="person-card-in group/face relative w-[6.25rem] shrink-0" style={staggerStyle(index)}>
            <Link
              href={buildPersonSearchHref({
                personId: person.tmdbPersonId,
                role: isPersonRole(person.role) ? person.role : "reparto",
                name: person.name,
                ...search,
              })}
              className={cn("group press-scale flex flex-col items-center gap-2 rounded-2xl px-1 py-1.5 text-center", focusRing)}
            >
              <Face person={person} priority={index < 6} />
              <span className={captionClass}>{person.name}</span>
              <span className={cn(subcaptionClass, "max-w-full")}>{person.roleLabel}</span>
            </Link>
            <button
              type="button"
              onClick={() => forget(person)}
              aria-label={`Quitar a ${person.name}`}
              className={cn(
                "absolute -top-2 right-0 flex size-11 items-center justify-center rounded-full",
                "transition-opacity duration-[var(--duration-hover)] ease-[var(--ease-out)]",
                "sm:opacity-0 sm:group-hover/face:opacity-100 sm:focus-visible:opacity-100",
                focusRing,
              )}
            >
              <span className={smallDiscClass}>
                <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
