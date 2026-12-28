"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { recordOpenedPerson } from "@/app/actions/history-people";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { useNavLabel, useNavOrigin } from "@/components/NavOriginTracker";
import { PersonCareer, type PersonStatusOf } from "@/components/tmdb-search/PersonCareer";
import { PersonHero, PersonPhoto, PersonTopNav, ROLE_WORK, RoleSwitch, useScrolledPast } from "@/components/tmdb-search/PersonHero";
import { PersonOscars } from "@/components/tmdb-search/PersonOscars";
import { enterWall, PersonWall } from "@/components/tmdb-search/PersonWall";
import type { SearchRowWiring } from "@/components/tmdb-search/SearchResultRow";
import { rowTitleClass } from "@/components/tmdb-search/estilos";
import { cn } from "@/lib/cn";
import { staggerStyle } from "@/lib/motion";
import { pageKeyOf } from "@/lib/nav-origin";
import { careerCountLine, careerFilms, originLine, seeAllLabel, wallTitle } from "@/lib/person-career";
import {
  buildPersonSearchHref,
  departmentLabel,
  isObscurePerson,
  menuRoles,
  roleForDepartment,
  todayIso,
  WALL_PARAM,
  WALL_VALUE,
  type DirectorHit,
  type FilmographyEntry,
  type PersonFilmography,
  type PersonHit,
  type PersonRole,
  type PersonSearchContext,
} from "@/lib/person-filmography";
import { buildSearchHref } from "@/lib/search-session";
import { focusRing } from "@/lib/ui";

/** «David Fincher · Dirección — Ver filmografía ›» on top of Todos / Películas / Series. */
export const DirectorSuggestion = ({
  director,
  onOpen,
}: {
  director: DirectorHit;
  onOpen: (director: DirectorHit) => void;
}) => (
  <button
    type="button"
    onClick={() => onOpen(director)}
    className={cn(
      "vidrio-panel person-card-in press-scale flex w-full min-w-0 items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:border-white/40",
      focusRing,
    )}
  >
    <PersonPhoto
      profilePath={director.profilePath}
      name={director.name}
      className="size-11"
      sizes="44px"
    />
    <span className="min-w-0 flex-1">
      <span className="block truncate font-medium text-paper">
        {director.name} <span className="font-normal text-paper/75">· {ROLE_WORK.director}</span>
      </span>
      <span className="block text-sm text-paper/75">Ver filmografía</span>
    </span>
    <span aria-hidden="true" className="shrink-0 text-paper/75">
      ›
    </span>
  </button>
);

const isObscure = isObscurePerson;

/** «Actuación», «Dirección · sin foto»: what the person is known for, so two of the same name can be told apart. */
const knownForLine = (person: PersonHit) =>
  [departmentLabel(person.department), isObscure(person) ? "sin foto" : null].filter(Boolean).join(" · ") || "Persona";

/** «Persona» chip with several (or loose) matches: pick one; the obscure homonyms go last, in gray. */
export const PersonPicker = ({
  people,
  onOpen,
}: {
  people: PersonHit[];
  onOpen: (person: PersonHit) => void;
}) => (
  <section className="space-y-3">
    <header className="flex items-end justify-between">
      <h2 className={rowTitleClass}>Personas</h2>
      <p className="text-sm text-paper/75">{people.length}</p>
    </header>
    <ul className="space-y-2">
      {[...people.filter((d) => !isObscure(d)), ...people.filter(isObscure)].map((person, index) => (
        <li key={person.id} className="stagger-in" style={staggerStyle(index)} data-person={isObscure(person) ? "obscure" : "known"}>
          <button
            type="button"
            onClick={() => onOpen(person)}
            className={cn(
              "vidrio-panel group press-scale flex w-full min-w-0 items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:border-white/40",
              focusRing,
            )}
          >
            <PersonPhoto
              profilePath={person.profilePath}
              name={person.name}
              className="size-12"
              sizes="48px"
            />
            <span className="min-w-0 flex-1">
              <span className={cn("line-clamp-2 font-medium leading-snug", isObscure(person) ? "text-paper/75" : "text-paper")}>
                {person.name}
              </span>
              <span className="block text-sm text-paper/75">{knownForLine(person)}</span>
            </span>
            <span className="shrink-0 text-paper/75" aria-hidden="true">
              ›
            </span>
          </button>
        </li>
      ))}
    </ul>
  </section>
);

/** What the «Persona» filter answers when it is not one clear person: the people to pick from, or nobody of that name. */
export const PersonMatches = ({ people, onOpen }: { people: PersonHit[]; onOpen: (person: PersonHit) => void }) =>
  people.length > 0 ? (
    <PersonPicker people={people} onOpen={onOpen} />
  ) : (
    <EmptyState
      variant="buscar"
      title="No encontramos a esa persona"
      description="Revisa el nombre, o busca en Todos una de sus películas."
    />
  );

/** A person found by name, painted before their work lands: in the role TMDB knows them for. */
export const pendingFromHit = (hit: PersonHit) => ({
  name: hit.name,
  profilePath: hit.profilePath,
  role: roleForDepartment(hit.department),
});

export type PersonViewState =
  | { kind: "ready"; data: PersonFilmography }
  | { kind: "error"; error: string; personId: number; role: PersonRole; name: string | null; missing?: boolean };

type PersonViewProps = {
  state: PersonViewState | null;
  /** Painted from the tap while the filmography loads. */
  pending: { name: string; profilePath: string | null; role: PersonRole } | null;
  statusOf: PersonStatusOf;
  /** `factsFor` here answers for the whole filmography (FIL-I16-1). */
  rows: SearchRowWiring;
  onRetry: () => void;
  /** «‹ Resultados»: only when there is a search to go back to. */
  backLabel: string | null;
  onBack: () => void;
  /** The same person in another role (same page, no new history entry). */
  onSwitchRole?: (role: PersonRole) => void;
  /** The user saved streaming platforms in Perfil: they go first on the wall (FIL-I30-2). */
  hasPlatforms?: boolean;
  /** What was typed, the chip and the Diario day: links from here keep them (FIL-149). */
  search?: PersonSearchContext;
  /** Inside Buscar's «Persona» chip: the search stays on top, so no «atrás» and no full-height portrait. */
  embedded?: boolean;
};

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** What the phone's status bar and Buscar's header cover: past it the name is gone. */
const SCRIM_OFFSET = 64;

const CareerSkeleton = () => (
  <div className="persona-career" role="status" aria-label="Cargando su carrera">
    <div className="persona-track" aria-hidden="true">
      <span className="persona-card shimmer" style={{ "--x-phone": 0, "--x-wide": 0, "--s-phone": 1, "--s-wide": 1, "--turn": "0deg", "--dim": 0 } as CSSProperties} />
    </div>
    <div className="persona-details flex flex-col items-center gap-3" aria-hidden="true">
      <span className="shimmer h-4 w-24 rounded-full" />
      <span className="shimmer h-9 w-52 rounded-full" />
      <span className="shimmer h-4 w-40 rounded-full" />
    </div>
  </div>
);

/** `?ver=todas` on the person's own URL: the wall is a page of its own for «atrás». */
const useWall = () => {
  const open = useSearchParams().get(WALL_PARAM) === WALL_VALUE;
  const router = useRouter();
  const { origin, action } = useNavOrigin();
  const setUrl = (how: "push" | "replace") => {
    const params = new URLSearchParams(window.location.search);
    if (how === "push") params.set(WALL_PARAM, WALL_VALUE);
    else params.delete(WALL_PARAM);
    const href = `/buscar?${params}`;
    if (how === "push") window.history.pushState(null, "", href);
    else window.history.replaceState(null, "", href);
    return href;
  };
  const close = () => {
    const params = new URLSearchParams(window.location.search);
    params.delete(WALL_PARAM);
    const fromPerson = origin !== null && pageKeyOf(origin.href) === pageKeyOf(`/buscar?${params}`);
    if (fromPerson && action().kind === "back") {
      router.back();
      return;
    }
    // Opened straight on the wall (a shared link, a reload): the person takes its place.
    setUrl("replace");
    window.scrollTo(0, 0);
  };
  return { open, show: () => setUrl("push"), close };
};

/**
 * One view for any person and role, «su carrera es la página» (FIL-99): the portrait with the name,
 * their films as one row of posters open on the one that comes next for you, and every title one
 * tap away in «Ver las N».
 */
export const PersonView = ({
  state,
  pending,
  statusOf,
  rows,
  onRetry,
  backLabel,
  onBack,
  onSwitchRole,
  hasPlatforms = false,
  search,
  embedded = false,
}: PersonViewProps) => {
  const data = !pending && state?.kind === "ready" ? state.data : null;
  const name = pending?.name ?? data?.person.name ?? (state?.kind === "error" && !state.missing ? state.name : null) ?? "";
  const profilePath = pending?.profilePath ?? data?.person.profilePath ?? null;
  const role = pending?.role ?? data?.role ?? (state?.kind === "error" ? state.role : "director");
  const wall = useWall();
  const onWall = wall.open && !embedded && data !== null;
  const title = data ? wallTitle(data.person) : "";
  // A ficha opened from here says «‹ Robert Eggers», or «‹ Todo Eggers» from the wall.
  useNavLabel((onWall ? title : name) || null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const scrolledPast = useScrolledPast(nameRef, SCRIM_OFFSET, name);

  // «Personas que viste» (FIL-I81-3): the page that opened is noted with its role, once per person and role.
  const openedId = data?.person.id ?? null;
  const openedName = data?.person.name ?? "";
  const openedPhoto = data?.person.profilePath ?? null;
  const openedRole = data?.role ?? null;
  useEffect(() => {
    if (openedId === null || openedRole === null || !openedName) {
      return;
    }
    void recordOpenedPerson({ tmdbPersonId: openedId, name: openedName, profilePath: openedPhoto, role: openedRole, roleLabel: null }).catch(() => undefined);
  }, [openedId, openedName, openedPhoto, openedRole]);

  // Phones: the portrait runs under the status bar; its scrim comes back once the name is gone.
  useEffect(() => {
    document.body.toggleAttribute("data-persona-scrolled", scrolledPast);
    return () => document.body.removeAttribute("data-persona-scrolled");
  }, [scrolledPast]);

  const today = todayIso();
  const films = data ? careerFilms(data) : [];
  const id = data ? `${data.person.id}:${data.role}` : "";
  const others = data?.others ?? [];
  const otherList = others.length > 0 ? <OtherAppearances entries={others} statusOf={statusOf} rows={rows} /> : null;

  if (onWall) {
    return (
      <div data-persona-view="page" className="persona-page">
        <PersonWall
          key={id}
          id={id}
          title={title}
          personName={name}
          films={films}
          others={others}
          today={today}
          hasPlatforms={hasPlatforms}
          statusOf={statusOf}
          rows={rows}
          onBack={wall.close}
          extra={otherList}
        />
      </div>
    );
  }

  // While another role loads, the same person keeps their portrait, Óscar and switch in place.
  const known = data ?? (state?.kind === "ready" && state.data.person.name === name ? state.data : null);
  const roles = known ? menuRoles(known) : [];
  const switchable = known !== null && onSwitchRole !== undefined && roles.length > 1;
  const origin = known ? originLine(known.person) : null;
  const line = [switchable ? null : state?.kind === "error" && state.missing ? null : ROLE_WORK[role], origin].filter(Boolean).join(" · ") || null;
  const seen = data ? data.entries.filter((entry) => statusOf(entry).status === "watched").length : 0;

  let body: ReactNode;
  if (pending || !state) {
    body = <CareerSkeleton />;
  } else if (state.kind === "error" && state.missing) {
    body = (
      <div className="mx-auto max-w-md space-y-3 px-5 py-12 text-center" data-persona-missing>
        <h2 className="font-serif text-2xl font-semibold text-paper">No encontramos a esa persona</h2>
        <p className="text-[0.9375rem] leading-relaxed text-paper/75">El enlace no lleva a nadie que conozcamos. Búscala por su nombre.</p>
        <Button href={buildSearchHref("", { mode: "person", watchedDate: search?.watchedDate, watchedDestination: search?.watchedDestination })} variant="secondary">
          Buscar por nombre
        </Button>
      </div>
    );
  } else if (state.kind === "error") {
    body = (
      <div className="mx-auto max-w-md space-y-3 px-5 py-12 text-center">
        <h3 className="font-serif text-2xl font-semibold text-paper">No se pudo cargar</h3>
        <p className="text-[0.9375rem] leading-relaxed text-paper/75">{state.error}</p>
        <Button type="button" variant="secondary" onClick={onRetry}>
          Reintentar
        </Button>
      </div>
    );
  } else if (films.length === 0) {
    body = (
      <div className="mx-auto max-w-2xl px-4 py-8">
        {otherList ?? (
          <EmptyState variant="buscar" title="Sin títulos para mostrar" description="TMDB todavía no tiene créditos de esta persona en este rol." />
        )}
      </div>
    );
  } else {
    const wallHref = `${buildPersonSearchHref({ personId: state.data.person.id, role: state.data.role, name, ...search })}&${WALL_PARAM}=${WALL_VALUE}`;
    const onSeeAll = (event: MouseEvent) => {
      // The button promises a number: the wall opens with all of them, whatever was filtered last time.
      enterWall(id);
      if (embedded || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
        return;
      }
      // Everything is already here: no trip to the server.
      event.preventDefault();
      wall.show();
    };
    body = (
      <PersonCareer
        key={id}
        id={id}
        films={films}
        seen={seen}
        today={today}
        statusOf={statusOf}
        rows={rows}
        footer={
          <div className="persona-footer">
            <p className="text-[0.9375rem] leading-5 text-paper">{careerCountLine(seen, state.data)}</p>
            {films.length > 1 || others.length > 0 ? (
              <Link
                href={wallHref}
                prefetch={false}
                onClick={onSeeAll}
                className={cn("vidrio press-scale inline-flex h-11 shrink-0 items-center gap-1.5 pr-3 pl-[1.125rem] text-[0.90625rem] font-semibold", focusRing)}
              >
                {seeAllLabel(films)}
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </Link>
            ) : null}
          </div>
        }
      />
    );
  }

  return (
    <div data-persona-view={embedded ? "embedded" : "page"} className="persona-page">
      <PersonHero
        name={name}
        profilePath={profilePath}
        photoEdge={known ? (known.person.photoEdge ?? null) : undefined}
        line={line}
        nameRef={nameRef}
        nav={embedded ? null : <PersonTopNav
            results={backLabel}
            onBackToResults={onBack}
            searchHref={buildSearchHref("", { watchedDate: search?.watchedDate, watchedDestination: search?.watchedDestination })}
          />}
      >
        {known && (known.oscars || switchable) ? (
          <div className="persona-hero-extras">
            {known.oscars ? <PersonOscars key={known.person.id} oscars={known.oscars} /> : null}
            {switchable ? <RoleSwitch role={role} roles={roles} counts={known.roles} onSwitch={onSwitchRole} /> : null}
          </div>
        ) : null}
      </PersonHero>
      {body}
    </div>
  );
};

/** Appearances that are not the work: folded, plain text, each still opens its ficha. */
const OtherAppearances = ({
  entries,
  statusOf,
  rows,
}: {
  entries: FilmographyEntry[];
  statusOf: PersonStatusOf;
  rows: SearchRowWiring;
}) => {
  const videos = entries.every((entry) => entry.aside === "video");
  const what = videos ? plural(entries.length, "videoclip", "videoclips") : plural(entries.length, "aparición", "apariciones");
  return (
    <details className="vidrio-panel group rounded-2xl px-4">
      <summary className={cn("flex min-h-11 cursor-pointer list-none items-center rounded-md text-sm text-paper/80 marker:hidden", focusRing)}>
        <span className="flex w-full items-center justify-between gap-3">
          <span>
            Otras apariciones · {entries.length} {what}
          </span>
          <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-paper/68 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </summary>
      <ul className="pb-3">
        {entries.map((entry) => (
          <li key={`${entry.kind}:${entry.tmdbId}`}>
            <Link
              href={rows.hrefFor(entry, statusOf(entry).titleId)}
              prefetch={false}
              onClick={() => rows.onOpen(entry)}
              className={cn("flex min-h-11 items-center gap-2 rounded text-sm text-paper/80 hover:text-paper", focusRing)}
            >
              {/* A long name takes two lines; the year is never what gets cut. */}
              <span className="line-clamp-2 min-w-0">{entry.name}</span>
              {entry.year ? <span className="shrink-0 text-paper/68">· {entry.year}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
};
