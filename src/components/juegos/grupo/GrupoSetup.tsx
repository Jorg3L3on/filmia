"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Avatar, Icon, RoundButton, Segmented } from "@/components/juegos/grupo/GrupoParts";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import {
  canStartMode,
  dealTeams,
  estimateMinutes,
  GRUPO_CATEGORIES,
  GRUPO_CATEGORY_IDS,
  formatMinutes,
  GRUPO_MAX_PLAYERS,
  GRUPO_TEAM_IDS,
  GRUPO_TIMER_DEFAULT,
  GRUPO_TIMER_OPTIONS,
  GRUPO_TEAM_NAMES,
  GRUPO_TEAMS_FROM,
  settleTimer,
  splitNames,
  type GrupoCategoryId,
  type GrupoFame,
  type GrupoLength,
  type GrupoMode,
  type GrupoSetup as Setup,
  type GrupoTeamId,
  type GrupoTimer,
} from "@/lib/juegos/grupo/core";
import { hashSeed } from "@/lib/juegos/seed";
import { buttonClass, fieldClass, focusRing } from "@/lib/ui";

/**
 * Preparing a partida (FIL-I70-3, boards A-1-jugadores and A-2-partida; modes FIL-I71-2, board
 * E-1-equipos): who plays, then how. The group of the last partida, its mode and its teams come
 * back filled in. Phone-first; on a laptop it sits centered.
 */

const MODE_OPTIONS = [
  { value: "clasico", label: "Clásico", line: "Cada acierto vale 3. Quien acierta sigue; quien falla pasa el turno." },
  { value: "bote", label: "El bote", line: "Cada acierto vale uno más que el anterior. Tras acertar: te plantas y guardas, o sigues y arriesgas todo." },
  { value: "equipos", label: "Equipos con robo", line: "Dos equipos y un capitán que rota. Si un equipo falla, el otro puede robarle el bote." },
] as const satisfies readonly { value: GrupoMode; label: string; line: string }[];

/** The mode a group of this size starts on when nothing is remembered. */
export const suggestedMode = (players: number): GrupoMode => (players >= GRUPO_TEAMS_FROM ? "equipos" : "bote");

const TEAM_TEXT: Record<GrupoTeamId, string> = { naranja: "text-[#ff9466]", azul: "text-[#8fb4ff]" };
const TEAM_BORDER: Record<GrupoTeamId, string> = { naranja: "border-[#ff9466]/45", azul: "border-[#8fb4ff]/45" };
const TEAM_DOT: Record<GrupoTeamId, string> = { naranja: "bg-[#ff9466]", azul: "bg-[#8fb4ff]" };

const TIMER_OPTIONS = GRUPO_TIMER_OPTIONS.map((seconds) => ({ value: String(seconds), label: seconds === 0 ? "Sin tiempo" : `${seconds} s` }));

const LENGTH_OPTIONS = [
  { value: "corta", label: "Corta" },
  { value: "normal", label: "Normal" },
  { value: "libre", label: "Libre" },
] as const satisfies readonly { value: GrupoLength; label: string }[];

const FAME_OPTIONS = [
  { value: "todos", label: "Las conoce todo mundo" },
  { value: "cinefilos", label: "Para cinéfilos" },
] as const satisfies readonly { value: GrupoFame; label: string }[];

const lengthLine = (setup: Pick<Setup, "categories" | "length">) => {
  const minutes = estimateMinutes(setup);
  const vueltas = setup.length === "corta" ? "Una vuelta" : setup.length === "normal" ? "Dos vueltas" : "Hasta que tú digas";
  return minutes == null ? `${vueltas}: la terminas desde el engrane.` : `${vueltas} por las categorías, unos ${formatMinutes(minutes)}.`;
};

const CategoryIcon = ({ id }: { id: GrupoCategoryId }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5">
    {id === "taquilla" ? (
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM13 5v2M13 17v2M13 11v2" />
    ) : id === "presupuesto" ? (
      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    ) : id === "duracion" ? (
      <>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2 2M9 2h6" />
      </>
    ) : id === "oscares" ? (
      <path d="M6 9a6 6 0 0 0 12 0V3H6zM6 5H3.5a2.5 2.5 0 0 0 0 5H6M18 5h2.5a2.5 2.5 0 0 1 0 5H18M12 15v4M8 21h8" />
    ) : id === "estreno" ? (
      <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4" />
    ) : id === "actores" ? (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ) : id === "nominaciones" ? (
      <path d="M12 3l2 4.1 4.5.6-3.3 3.2.8 4.5L12 13.2l-4 2.2.8-4.5L5.5 7.7 10 7.1zM8 21l4-3 4 3" />
    ) : (
      <path d="M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.5L12 16l-5 2.9 1.2-5.5L4 9.6l5.6-.6z" />
    )}
  </svg>
);

export const GrupoSetupScreen = ({
  initial,
  remembered,
  starting,
  error,
  onStart,
}: {
  initial: Setup;
  /** The names came from the last partida. */
  remembered: boolean;
  starting: boolean;
  error: string | null;
  onStart: (setup: Setup) => void;
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [names, setNames] = useState<string[]>(initial.names);
  const [draft, setDraft] = useState("");
  const [categories, setCategories] = useState<GrupoCategoryId[]>(initial.categories);
  const [length, setLength] = useState<GrupoLength>(initial.length);
  const [fame, setFame] = useState<GrupoFame>(initial.fame);
  const [timer, setTimer] = useState<GrupoTimer>(initial.timer ?? GRUPO_TIMER_DEFAULT);
  const [mode, setMode] = useState<GrupoMode | null>(remembered ? initial.mode : null);
  const [teamByName, setTeamByName] = useState<Record<string, GrupoTeamId>>(() =>
    Object.fromEntries(initial.names.flatMap((name, index) => (initial.teams?.[index] ? [[name, initial.teams[index]]] : []))),
  );
  const [shuffles, setShuffles] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const full = names.length >= GRUPO_MAX_PLAYERS;

  const add = () => {
    const added = splitNames(draft, names).slice(0, GRUPO_MAX_PLAYERS - names.length);
    if (added.length > 0) setNames([...names, ...added]);
    setDraft("");
    input.current?.focus();
  };

  const move = (index: number, by: -1 | 1) => {
    const target = index + by;
    if (target < 0 || target >= names.length) return;
    const next = [...names];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setNames(next);
  };

  const shuffle = () => {
    const seed = `${Date.now()}|${shuffles}`;
    setShuffles(shuffles + 1);
    setNames([...names].sort((a, b) => hashSeed(`${seed}|${a}`) - hashSeed(`${seed}|${b}`)));
  };

  const chosenMode = mode ?? suggestedMode(names.length);
  // Names without a team yet (new, or never dealt) take turns between the two, after the others.
  const teams: GrupoTeamId[] = (() => {
    const counts = { naranja: 0, azul: 0 };
    for (const name of names) if (teamByName[name]) counts[teamByName[name]] += 1;
    return names.map((name) => {
      const known = teamByName[name];
      if (known) return known;
      const team: GrupoTeamId = counts.azul < counts.naranja ? "azul" : "naranja";
      counts[team] += 1;
      return team;
    });
  })();
  const teamsReady = GRUPO_TEAM_IDS.every((team) => teams.includes(team));
  const canStart = canStartMode(chosenMode, names.length) && (chosenMode !== "equipos" || teamsReady);

  const switchTeam = (name: string, team: GrupoTeamId) => setTeamByName({ ...teamByName, ...Object.fromEntries(names.map((each, index) => [each, teams[index]!])), [name]: team === "naranja" ? "azul" : "naranja" });

  const shuffleTeams = () => {
    const seed = `${Date.now()}|t${shuffles}`;
    setShuffles(shuffles + 1);
    const order = [...names].sort((a, b) => hashSeed(`${seed}|${a}`) - hashSeed(`${seed}|${b}`));
    const dealt = dealTeams(order.length);
    setTeamByName(Object.fromEntries(order.map((name, index) => [name, dealt[index]!])));
  };

  const toggle = (id: GrupoCategoryId) =>
    setCategories((current) =>
      current.includes(id) ? (current.length === 1 ? current : current.filter((each) => each !== id)) : GRUPO_CATEGORY_IDS.filter((each) => each === id || current.includes(each)),
    );

  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col gap-5 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))]" data-grupo="preparar" data-step={step}>
      <div className="flex items-center gap-3">
        {step === 1 ? (
          <Link href={JUEGOS_PATH} aria-label="Volver a Extras" className={cn("grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-paper", focusRing)}>
            <Icon name="back" />
          </Link>
        ) : (
          <RoundButton label="Volver a quiénes juegan" onClick={() => setStep(1)}>
            <Icon name="back" />
          </RoundButton>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Mayor o menor en grupo · {step} de 2</p>
          <h1 className="truncate font-serif text-[1.45rem] font-semibold leading-tight text-paper">{step === 1 ? "¿Quiénes juegan?" : "La partida"}</h1>
        </div>
      </div>

      {step === 1 ? (
        <>
          <p className="text-[15px] leading-snug text-fog">Juegan por turnos, en este orden. Tú tocas lo que diga cada quien.</p>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              add();
            }}
          >
            <label htmlFor="grupo-nombre" className="sr-only">
              Nombre
            </label>
            <input
              ref={input}
              id="grupo-nombre"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={full ? "Ya son 24" : "Nombre"}
              autoComplete="off"
              enterKeyHint="done"
              disabled={full}
              className={cn(fieldClass, "min-h-12 flex-1 text-base")}
            />
            <button type="submit" disabled={full || draft.trim() === ""} className={buttonClass({ variant: "secondary", size: "md", className: "min-h-12 px-4" })}>
              Agregar
            </button>
          </form>

          {names.length > 0 ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-fog">
                  {names.length} {names.length === 1 ? "persona" : "personas"}
                </span>
                {names.length > 1 ? (
                  <button type="button" onClick={shuffle} className={cn("flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent", focusRing)}>
                    <Icon name="shuffle" className="size-4" />
                    Revolver
                  </button>
                ) : null}
              </div>
              <ol className="flex flex-col gap-1.5" aria-label="Orden de los turnos">
                {names.map((name, index) => (
                  <li key={name} className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-surface py-1.5 pl-3 pr-1.5" data-grupo="jugador">
                    <span className="w-5 text-right text-sm tabular-nums text-fog">{index + 1}</span>
                    <Avatar index={index} name={name} className="size-9 text-[15px]" />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-paper">{name}</span>
                    <span className="flex shrink-0 items-center">
                      <button type="button" aria-label={`Subir a ${name}`} disabled={index === 0} onClick={() => move(index, -1)} className={cn("grid size-11 place-items-center rounded-full text-fog hover:text-paper disabled:opacity-30", focusRing)}>
                        <Icon name="up" />
                      </button>
                      <button type="button" aria-label={`Bajar a ${name}`} disabled={index === names.length - 1} onClick={() => move(index, 1)} className={cn("grid size-11 place-items-center rounded-full text-fog hover:text-paper disabled:opacity-30", focusRing)}>
                        <Icon name="down" />
                      </button>
                      <button type="button" aria-label={`Quitar a ${name}`} onClick={() => setNames(names.filter((each) => each !== name))} className={cn("grid size-11 place-items-center rounded-full text-fog hover:text-danger", focusRing)}>
                        <Icon name="close" className="size-[18px]" />
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
              {remembered ? <p className="px-1 text-xs leading-snug text-fog">Es el grupo de tu última partida. Cambia lo que quieras.</p> : null}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#3a4452] px-6 py-8 text-center">
              <span className="font-serif text-lg font-semibold text-paper">Escribe el primer nombre</span>
              <span className="text-sm leading-snug text-fog">De 1 a 24 personas. Si juegas sola o solo, también cuenta.</span>
            </div>
          )}

          <div className="flex-1" />
          <button type="button" disabled={names.length === 0} onClick={() => setStep(2)} className={buttonClass({ variant: "primary", size: "lg", className: "min-h-14 w-full text-base" })}>
            Siguiente
          </button>
        </>
      ) : (
        <>
          <section aria-labelledby="grupo-modo" className="flex flex-col gap-2">
            <h2 id="grupo-modo" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
              ¿Cómo juegan?
            </h2>
            <div role="radiogroup" aria-labelledby="grupo-modo" className="flex flex-col gap-2">
              {MODE_OPTIONS.map((option) => {
                const on = option.value === chosenMode;
                const blocked = !canStartMode(option.value, names.length);
                const suggested = option.value === "equipos" && names.length >= GRUPO_TEAMS_FROM;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={blocked}
                    onClick={() => setMode(option.value)}
                    className={cn(
                      "flex min-h-[4.25rem] items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors disabled:opacity-45",
                      on ? "border-accent/60 bg-accent/10" : "border-line bg-surface",
                      focusRing,
                    )}
                    data-grupo-modo={option.value}
                  >
                    <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-accent bg-accent" : "border-[#3a4452]")} aria-hidden="true">
                      {on ? <span className="size-2 rounded-full bg-[#2a1206]" /> : null}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold text-paper">
                        {option.label}
                        {suggested ? <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-star">Para {names.length}, el mejor</span> : null}
                      </span>
                      <span className="text-[13px] leading-snug text-fog">{blocked ? "Hacen falta al menos dos personas." : option.line}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {chosenMode === "equipos" && canStartMode("equipos", names.length) ? (
            <section aria-labelledby="grupo-equipos" className="flex flex-col gap-2" data-grupo="equipos">
              <div className="flex items-center justify-between px-1">
                <h2 id="grupo-equipos" className="text-xs font-semibold uppercase tracking-[0.14em] text-fog">
                  Equipos
                </h2>
                <button type="button" onClick={shuffleTeams} className={cn("flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent", focusRing)}>
                  <Icon name="shuffle" className="size-4" />
                  Revolver equipos
                </button>
              </div>
              {GRUPO_TEAM_IDS.map((team) => {
                const members = names.filter((_, index) => teams[index] === team);
                return (
                  <div key={team} className={cn("flex flex-col gap-2.5 rounded-2xl border bg-surface p-3", TEAM_BORDER[team])} data-grupo-equipo={team}>
                    <div className="flex items-center gap-2">
                      <span className={cn("size-3 rounded-full", TEAM_DOT[team])} aria-hidden="true" />
                      <h3 className={cn("flex-1 font-serif text-lg font-semibold", TEAM_TEXT[team])}>{GRUPO_TEAM_NAMES[team]}</h3>
                      <span className="text-xs text-fog">
                        {members.length} {members.length === 1 ? "persona" : "personas"}
                      </span>
                    </div>
                    {members.length > 0 ? (
                      <ul className="flex flex-wrap gap-2">
                        {members.map((name) => (
                          <li key={name}>
                            <button
                              type="button"
                              onClick={() => switchTeam(name, team)}
                              aria-label={`Pasar a ${name} a ${GRUPO_TEAM_NAMES[team === "naranja" ? "azul" : "naranja"]}`}
                              className={cn("flex min-h-11 items-center rounded-full border border-[#3a4452] bg-[#232a31] px-3.5 text-[15px] font-semibold text-paper", focusRing)}
                            >
                              {name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-danger">Pasa a alguien a este equipo.</p>
                    )}
                  </div>
                );
              })}
              <p className="px-1 text-xs leading-snug text-fog">Toca un nombre para cambiarlo de equipo. El capitán rota en cada turno, en este orden.</p>
            </section>
          ) : null}

          <section aria-labelledby="grupo-cats" className="flex flex-col gap-2">
            <h2 id="grupo-cats" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
              Categorías
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {GRUPO_CATEGORY_IDS.map((id) => {
                const on = categories.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(id)}
                    className={cn(
                      "flex min-h-14 min-w-0 items-center gap-2 rounded-2xl border px-3 py-2 text-left transition-colors",
                      on ? "border-accent/60 bg-accent/10 text-paper" : "border-line bg-surface text-fog",
                      focusRing,
                    )}
                    data-grupo-cat={id}
                  >
                    <span className={cn("shrink-0", on ? "text-accent" : "text-fog")}>
                      <CategoryIcon id={id} />
                    </span>
                    <span className="min-w-0 flex-1 text-[15px] font-semibold leading-tight">{GRUPO_CATEGORIES[id].label}</span>
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-accent bg-accent text-[#2a1206]" : "border-[#3a4452]")}>
                      {on ? <Icon name="check" className="size-3.5" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="px-1 text-xs text-fog">Cambian cada 10 películas.</p>
          </section>

          <section aria-labelledby="grupo-duracion" className="flex flex-col gap-2">
            <h2 id="grupo-duracion" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
              Duración
            </h2>
            <Segmented label="Duración" value={length} options={LENGTH_OPTIONS} onChange={setLength} />
            <p className="px-1 text-xs text-fog">{lengthLine({ categories, length })}</p>
          </section>

          <section aria-labelledby="grupo-peliculas" className="flex flex-col gap-2">
            <h2 id="grupo-peliculas" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
              Películas
            </h2>
            <Segmented label="Películas" value={fame} options={FAME_OPTIONS} onChange={setFame} />
            <p className="px-1 text-xs text-fog">{fame === "todos" ? "Las más vistas: nadie se queda fuera." : "También las que solo conoce quien ve mucho cine."}</p>
          </section>

          <section aria-labelledby="grupo-tiempo" className="flex flex-col gap-2">
            <h2 id="grupo-tiempo" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
              Tiempo por jugada
            </h2>
            <Segmented label="Tiempo por jugada" value={String(timer)} options={TIMER_OPTIONS} onChange={(value) => setTimer(settleTimer(Number(value)))} />
          </section>

          <div className="flex gap-3 rounded-2xl border border-line bg-[#12161a] px-4 py-3.5">
            <Icon name="tv" className="mt-0.5 size-5 text-accent" />
            <p className="text-sm leading-snug text-fog">
              <b className="font-semibold text-paper">Comparte esta pantalla a la tele</b> (AirPlay, Chromecast o un cable) y deja el aparato a la mano: el engrane de arriba tiene todo lo demás.
            </p>
          </div>

          <div className="flex-1" />
          {error ? (
            <p role="alert" className="rounded-xl bg-danger-well px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            disabled={starting || !canStart}
            onClick={() => onStart({ names, categories, length, fame, timer, mode: chosenMode, teams: chosenMode === "equipos" ? teams : undefined })}
            className={buttonClass({ variant: "primary", size: "lg", className: "min-h-14 w-full text-base" })}
            data-grupo="empezar"
          >
            {starting ? "Barajando películas…" : "Empezar la partida"}
          </button>
        </>
      )}
    </div>
  );
};
