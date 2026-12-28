"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from "react";
import { useNavOrigin } from "@/components/NavOriginTracker";
import { cn } from "@/lib/cn";
import { dockSearch } from "@/lib/dock-search";
import { pathOf } from "@/lib/nav-origin";
import { portraitTone, splitName } from "@/lib/person-career";
import type { PersonRole } from "@/lib/person-filmography";
import { tmdbProfileUrl } from "@/lib/tmdb-images";
import { focusRing } from "@/lib/ui";

/** Round TMDB profile photo; no photo, no placeholder. */
export const PersonPhoto = ({
  profilePath,
  name,
  className,
  sizes,
}: {
  profilePath: string | null;
  name: string;
  className: string;
  sizes: string;
}) => {
  const src = tmdbProfileUrl(profilePath);
  if (!src) {
    return null;
  }
  return (
    <span
      className={cn(
        "relative shrink-0 overflow-hidden rounded-full bg-well ring-1 ring-white/15 shadow-[0_10px_24px_-12px_rgb(0_0_0/0.8)]",
        className,
      )}
    >
      <Image
        src={src}
        alt={`Foto de ${name}`}
        fill
        sizes={sizes}
        className="object-cover"
        unoptimized
      />
    </span>
  );
};

/** The roles as the person's work, for the switch. */
export const ROLE_WORK: Record<PersonRole, string> = {
  director: "Dirección",
  reparto: "Actuación",
  fotografia: "Fotografía",
  guion: "Guion",
  musica: "Música",
};

/** «Dirección 17 · Fotografía 4»: the same person in another role. */
export const RoleSwitch = ({
  role,
  roles,
  counts,
  onSwitch,
}: {
  role: PersonRole;
  roles: PersonRole[];
  counts: Record<PersonRole, number>;
  onSwitch: (role: PersonRole) => void;
}) => (
  <div role="group" aria-label="Rol" className="persona-roles inline-flex max-w-full overflow-x-auto rounded-full p-[3px] [scrollbar-width:none]">
    {roles.map((option) => (
      <button
        key={option}
        type="button"
        aria-pressed={option === role}
        onClick={() => (option === role ? undefined : onSwitch(option))}
        className={cn(
          "h-11 rounded-full px-3 text-sm font-semibold whitespace-nowrap transition-colors duration-[var(--duration-hover)] min-[390px]:px-4",
          option === role ? "bg-white/18 text-paper" : "text-paper/75 hover:text-paper",
          focusRing,
        )}
      >
        {ROLE_WORK[option]} <span className="font-normal">{counts[option]}</span>
      </button>
    ))}
  </div>
);

/**
 * The portrait and the name (FIL-99): the photo in black and white melts into the page and the name
 * is the size of a film title. Without a photo the name stands alone.
 */
export const PersonHero = ({
  name,
  profilePath,
  photoEdge,
  line,
  nameRef,
  nav,
  children,
}: {
  name: string;
  profilePath: string | null;
  /** How light the photo's background is; undefined while the person loads (the photo waits). */
  photoEdge: number | null | undefined;
  /** «Director · New York City, 1983». */
  line: string | null;
  nameRef: RefObject<HTMLHeadingElement | null>;
  nav: ReactNode;
  /** Óscar link and role switch. */
  children?: ReactNode;
}) => {
  const src = tmdbProfileUrl(profilePath, "h632");
  const { tone, brightness } = portraitTone(photoEdge);
  const parts = splitName(name);
  const longest = Math.max(...parts.map((part) => part.length), 6);
  return (
    <header className={cn("persona-hero", !src && "is-plain")}>
      {src ? (
        <div
          className="persona-portrait"
          data-tone={tone}
          data-waiting={photoEdge === undefined || undefined}
          style={{ "--photo-brightness": brightness } as CSSProperties}
        >
          <Image src={src} alt={`Foto de ${name}`} width={421} height={632} priority unoptimized />
        </div>
      ) : null}
      {nav ? <div className="persona-hero-nav">{nav}</div> : null}
      <div className="persona-hero-text">
        {name ? (
          <h2 ref={nameRef} className="persona-name font-serif" style={{ "--name-len": longest } as CSSProperties}>
            {parts.map((part, index) => (
              <span key={index} className="block">
                {part}
                {index < parts.length - 1 ? " " : null}
              </span>
            ))}
          </h2>
        ) : null}
        {line ? <p className="persona-line">{line}</p> : null}
        {children}
      </div>
    </header>
  );
};

/** True once the element has scrolled out above the top edge (minus `offset` px of header). */
export const useScrolledPast = (
  ref: RefObject<HTMLElement | null>,
  offset: number,
  /** Watches again when this changes: the element was not there, or is another one. */
  key = "",
) => {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) {
          setPast(
            !entry.isIntersecting && entry.boundingClientRect.top < offset,
          );
        }
      },
      { rootMargin: `-${offset}px 0px 0px 0px` },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, offset, key]);
  return past;
};

const ChevronLeft = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m15 18-6-6 6-6" />
  </svg>
);

/** The page's round glass button (back, search, close). */
export const personaDiscClass = cn("persona-glass press-scale flex size-11 shrink-0 items-center justify-center rounded-full text-paper", focusRing);

/** A disc on phones; on wider screens the destination is written next to the arrow. */
export const BackTo = ({ label }: { label: string }) => (
  <>
    <span className="persona-glass flex size-11 shrink-0 items-center justify-center rounded-full text-paper sm:hidden">
      <ChevronLeft />
    </span>
    <span className="hidden h-11 min-w-0 items-center gap-1.5 text-[0.9375rem] text-paper/80 group-hover:text-paper sm:flex">
      <ChevronLeft />
      <span className="truncate">{label}</span>
    </span>
  </>
);

export const backToClass = cn("group press-scale flex min-w-0 items-center rounded-full", focusRing);

const noopSubscribe = () => () => {};

/**
 * The person view's own navigation, over the portrait: «atrás» to the results it came
 * from, or to the page that opened it, and a search disc. On phones it replaces Buscar's top field.
 */
export const PersonTopNav = ({
  results,
  onBackToResults,
  searchHref,
}: {
  /** The search behind this person («Resultados de "x"»), when there is one. */
  results: string | null;
  onBackToResults: () => void;
  /** Where the search disc goes: Buscar, still on the Diario day when there is one. */
  searchHref: string;
}) => {
  const router = useRouter();
  const { origin, label, action } = useNavOrigin();
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const showOrigin =
    !results && hydrated && origin && pathOf(origin.href) !== "/buscar";

  return (
    <div className="flex items-center justify-between gap-3">
      {results ? (
        <button
          type="button"
          onClick={onBackToResults}
          aria-label={`Volver a ${results}`}
          className={backToClass}
        >
          <BackTo label={results} />
        </button>
      ) : showOrigin ? (
        <Link
          href={origin.href}
          prefetch={false}
          aria-label={`Volver a ${label}`}
          onClick={(event) => {
            if (
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.button !== 0
            ) {
              return;
            }
            event.preventDefault();
            const next = action();
            if (next.kind === "back") {
              router.back();
            } else {
              router.push(next.href);
            }
          }}
          className={backToClass}
        >
          <BackTo label={label} />
        </Link>
      ) : (
        <span />
      )}
      {/* Wider screens keep «Buscar» in the header. */}
        <Link
          href={searchHref}
          aria-label="Buscar"
          onClick={() => dockSearch.requestFocus()}
          className={cn(personaDiscClass, "sm:hidden")}
        >
          <svg
            viewBox="0 0 24 24"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="m20 20-3.8-3.8" />
          </svg>
        </Link>
    </div>
  );
};
