"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { TIEMPOS } from "@/components/juegos/grupo/GrupoAjustes";
import { EQUIPO } from "@/components/juegos/grupo/GrupoMarcador";
import { useAncho } from "@/components/juegos/grupo/forma";
import { ElegirMonstruito } from "@/components/juegos/monstruitos/ElegirMonstruito";
import { butaca, Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { Ic } from "@/components/juegos/piezas/Ic";
import { Opciones } from "@/components/juegos/piezas/Piezas";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import {
  canStartMode,
  dealTeams,
  estimateMinutes,
  formatMinutes,
  freeCritter,
  GRUPO_CATEGORIES,
  GRUPO_CATEGORY_IDS,
  GRUPO_MAX_PLAYERS,
  GRUPO_TEAM_IDS,
  GRUPO_TEAM_NAMES,
  GRUPO_TEAMS_FROM,
  GRUPO_TIMER_DEFAULT,
  settleCritters,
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
import { MAYOR_SALA_PATH } from "@/lib/juegos/grupo/sala";
import { hashSeed } from "@/lib/juegos/seed";
import { suena } from "@/lib/juegos/sonidos";

/**
 * Preparing a partida (FIL-I70-3; redrawn in FIL-I96): everyone takes a seat in front of the screen with
 * their monstruito, then how it is played. On a laptop both are side by side; on a phone, one after the other.
 */

const MODOS = [
  { value: "clasico", label: "Clásico", line: "Cada acierto vale 3. Quien falla pasa el turno.", tickets: ["+3", "+3", "+3"] },
  { value: "bote", label: "El bote", line: "Cada acierto vale uno más. Guardas o arriesgas todo.", tickets: ["+1", "+2", "+3"] },
  { value: "equipos", label: "Equipos con robo", line: "Si un equipo falla, el otro puede robarle.", tickets: ["+1", "+2", "robo"] },
] as const satisfies readonly { value: GrupoMode; label: string; line: string; tickets: readonly string[] }[];

/** The mode a group of this size starts on when nothing is remembered. */
export const suggestedMode = (players: number): GrupoMode => (players >= GRUPO_TEAMS_FROM ? "equipos" : "bote");

const DURACIONES = [
  { value: "corta", label: "Corta" },
  { value: "normal", label: "Normal" },
  { value: "libre", label: "Libre" },
] as const satisfies readonly { value: GrupoLength; label: string }[];

const PELICULAS = [
  { value: "todos", label: "Todo mundo", aria: "Las que conoce todo mundo" },
  { value: "cinefilos", label: "Cinéfilos", aria: "Para cinéfilos" },
] as const satisfies readonly { value: GrupoFame; label: string; aria: string }[];

const CORTAS: Partial<Record<GrupoCategoryId, string>> = { imdb: "Nota IMDb", estreno: "Estreno" };

const lengthLine = (setup: Pick<Setup, "categories" | "length">) => {
  const minutes = estimateMinutes(setup);
  const rounds = setup.length === "corta" ? "Una vuelta" : setup.length === "normal" ? "Dos vueltas" : "Hasta que ustedes digan";
  return minutes == null ? `${rounds}: se termina desde el engrane.` : `${rounds} a las categorías, unos ${formatMinutes(minutes)}.`;
};

type Persona = { name: string; critter: number; team?: GrupoTeamId };

export const GrupoSetupScreen = ({
  initial,
  remembered,
  starting,
  error,
  onStart,
  onChange,
}: {
  initial: Setup;
  /** The names came from the last partida. */
  remembered: boolean;
  starting: boolean;
  error: string | null;
  onStart: (setup: Setup) => void;
  /** Every change to the table, to keep it on this phone while it is being set. */
  onChange?: (setup: Partial<Setup>) => void;
}) => {
  const ancho = useAncho();
  const [step, setStep] = useState<1 | 2>(1);
  const [people, setPeople] = useState<Persona[]>(() => {
    const critters = settleCritters(initial.names.length, initial.critters);
    return initial.names.map((name, index) => ({ name, critter: critters[index]!, team: initial.teams?.[index] }));
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [draft, setDraft] = useState("");
  const [repetido, setRepetido] = useState(false);
  const [categories, setCategories] = useState<GrupoCategoryId[]>(initial.categories);
  const [length, setLength] = useState<GrupoLength>(initial.length);
  const [fame, setFame] = useState<GrupoFame>(initial.fame);
  const [timer, setTimer] = useState<GrupoTimer>(initial.timer ?? GRUPO_TIMER_DEFAULT);
  const [mode, setMode] = useState<GrupoMode | null>(remembered ? initial.mode : null);
  const [shuffles, setShuffles] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const count = people.length;
  const names = people.map((person) => person.name);
  const full = count >= GRUPO_MAX_PLAYERS;
  const at = people.findIndex((person) => person.name === selected);
  const picked = people[at];

  const add = () => {
    const added = splitNames(draft, names).slice(0, GRUPO_MAX_PLAYERS - count);
    if (added.length === 0) {
      // Nothing was added and what they wrote stays: a repeated name only needs a letter more.
      setRepetido(splitNames(draft).length > 0);
      input.current?.focus();
      return;
    }
    setDraft("");
    const next = [...people];
    for (const name of added) next.push({ name, critter: freeCritter(next.map((person) => person.critter)) });
    setPeople(next);
    suena("turno", { k: next.length - 1 });
    // One person picks their monstruito right away; a pasted list gets one each.
    setSelected(added.length === 1 ? added[0]! : null);
    setChoosing(added.length === 1);
    if (added.length > 1) input.current?.focus();
  };

  const move = (by: -1 | 1) => {
    const target = at + by;
    if (at < 0 || target < 0 || target >= count) return;
    const next = [...people];
    [next[at], next[target]] = [next[target]!, next[at]!];
    setPeople(next);
  };

  const shuffled = <T,>(list: readonly T[], key: (each: T) => string) => {
    const seed = `${Date.now()}|${shuffles}`;
    setShuffles(shuffles + 1);
    return [...list].sort((a, b) => hashSeed(`${seed}|${key(a)}`) - hashSeed(`${seed}|${key(b)}`));
  };

  const chosenMode = mode ?? suggestedMode(count);
  // Whoever has no team yet (new, or never dealt) takes turns between the two, after the others.
  const teams = people.reduce<GrupoTeamId[]>((out, person, index) => {
    const known = [...out, ...people.slice(index).flatMap((each) => (each.team ? [each.team] : []))];
    const size = (team: GrupoTeamId) => known.filter((each) => each === team).length;
    return [...out, person.team ?? (size("azul") < size("naranja") ? "azul" : "naranja")];
  }, []);
  const teamsReady = GRUPO_TEAM_IDS.every((team) => teams.includes(team));
  const canStart = count > 0 && canStartMode(chosenMode, count) && (chosenMode !== "equipos" || teamsReady);

  const guarda = useRef(onChange);
  useEffect(() => {
    guarda.current = onChange;
  });
  useEffect(() => {
    guarda.current?.({
      names: people.map((person) => person.name),
      critters: people.map((person) => person.critter),
      teams: people.length > 0 && people.every((person) => person.team) ? people.map((person) => person.team!) : undefined,
      categories,
      length,
      fame,
      timer,
      mode: mode ?? undefined,
    });
  }, [people, categories, length, fame, timer, mode]);

  const switchTeam = (index: number) => setPeople(people.map((person, each) => ({ ...person, team: each === index ? (teams[each] === "naranja" ? "azul" : "naranja") : teams[each] })));
  const shuffleTeams = () => {
    const dealt = dealTeams(count);
    const order = shuffled(names, (name) => name);
    setPeople(people.map((person) => ({ ...person, team: dealt[order.indexOf(person.name)] })));
  };
  const toggle = (id: GrupoCategoryId) =>
    setCategories((current) =>
      current.includes(id) ? (current.length === 1 ? current : current.filter((each) => each !== id)) : GRUPO_CATEGORY_IDS.filter((each) => each === id || current.includes(each)),
    );

  // Empty seats complete the row, with at least one free.
  const row = ancho ? 5 : 3;
  const seats = Math.min(GRUPO_MAX_PLAYERS, Math.max(ancho ? 15 : 9, Math.ceil((count + 1) / row) * row));

  const gente = (
    <section className="jg-gente" aria-labelledby="jg-gente">
      <h1 id="jg-gente" className="jg-sf">
        ¿Quién se sienta?
      </h1>
      <i className="jg-pantalla" aria-hidden="true" />
      <ol className="jg-butacas" aria-label="Butacas, en orden de turno">
        {Array.from({ length: seats }, (_, index) => {
          const person = people[index];
          if (!person)
            return (
              <li key={`v${index}`} className="jg-butaca jg-butaca--vacia" aria-hidden="true">
                {index + 1}
              </li>
            );
          const tono = butaca(index);
          const on = person.name === selected;
          return (
            <li key={person.name} data-grupo="jugador">
              <button
                type="button"
                className="jg-butaca jg-press"
                aria-pressed={on}
                aria-label={`Butaca ${index + 1}, ${person.name}`}
                style={{ background: tono.hondo }}
                onClick={() => setSelected(on ? null : person.name)}
              >
                <Monstruito critter={person.critter} seat={index} gesto={on ? "ok" : "n"} busto />
                <span style={{ background: tono.color, color: tono.tinta }}>
                  <span>{person.name}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="jg-gente-barra">
        {picked ? (
          <>
            <b>{picked.name}</b>
            <div>
              <button type="button" className="jg-vidrio jg-redondo jg-press" aria-label={`Mover a ${picked.name} antes`} disabled={at === 0} onClick={() => move(-1)}>
                <Ic name="atras" />
              </button>
              <button type="button" className="jg-vidrio jg-redondo jg-press" aria-label={`Mover a ${picked.name} después`} disabled={at === count - 1} onClick={() => move(1)}>
                <Ic name="sig" />
              </button>
              <button type="button" className="jg-vidrio jg-press" onClick={() => setChoosing(true)}>
                Personaje
              </button>
              <button
                type="button"
                className="jg-vidrio jg-redondo jg-press jg-quitar"
                aria-label={`Quitar a ${picked.name}`}
                onClick={() => {
                  setPeople(people.filter((person) => person !== picked));
                  setSelected(null);
                }}
              >
                <Ic name="x" />
              </button>
            </div>
          </>
        ) : (
          <>
            <span>{count === 0 ? "De 1 a 24 personas" : count === 1 ? "1 persona" : `${count} personas, en orden de turno`}</span>
            {count > 1 ? (
              <button type="button" className="jg-vidrio jg-press" onClick={() => setPeople(shuffled(people, (person) => person.name))}>
                <Ic name="revolver" size={18} />
                Revolver
              </button>
            ) : null}
          </>
        )}
      </div>
      <form
        className="jg-campo"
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
          aria-invalid={repetido || undefined}
          aria-describedby={repetido ? "grupo-repetido" : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            setRepetido(false);
          }}
          placeholder={full ? "Ya son 24" : count === 0 ? "Escribe el primer nombre" : "Nombre"}
          autoComplete="off"
          enterKeyHint="done"
          disabled={full}
        />
        <button type="submit" className="jg-cristal jg-redondo jg-press" aria-label="Sentar" disabled={full || draft.trim() === ""}>
          <Ic name="plus" size={24} />
        </button>
        {repetido ? (
          <p id="grupo-repetido" role="alert">
            Ya hay alguien con ese nombre. Usa otro.
          </p>
        ) : null}
      </form>
    </section>
  );

  const reglas = (
    <section className="jg-reglas" aria-label="Cómo se juega">
      {ancho ? <h2 className="jg-sf">¿Cómo se juega?</h2> : null}
      <div role="radiogroup" aria-label="Modo de juego" className="jg-modos">
        {MODOS.map((option) => {
          const blocked = !canStartMode(option.value, Math.max(1, count));
          return (
            <button key={option.value} type="button" role="radio" aria-checked={option.value === chosenMode} disabled={blocked} className="jg-press" onClick={() => setMode(option.value)} data-grupo-modo={option.value}>
              <span>
                <b className="jg-sf">{option.label}</b>
                <span>{blocked ? "Hacen falta al menos dos personas." : option.line}</span>
              </span>
              <span className="jg-modos-lado">
                <span aria-hidden="true">
                  {option.tickets.map((ticket, index) => (
                    <i key={index} className="jg-bo" data-robo={ticket === "robo" ? "true" : undefined}>
                      {ticket}
                    </i>
                  ))}
                </span>
                {count > 1 && option.value === suggestedMode(count) ? <span>El mejor para {count}</span> : null}
              </span>
            </button>
          );
        })}
      </div>

      {chosenMode === "equipos" && canStartMode("equipos", count) ? (
        <div className="jg-equipos" data-grupo="equipos">
          <div className="jg-fila">
            <h3>Equipos. Toca a alguien para cambiarlo</h3>
            <button type="button" className="jg-vidrio jg-press" onClick={shuffleTeams}>
              <Ic name="revolver" size={18} />
              Revolver
            </button>
          </div>
          <div>
            {GRUPO_TEAM_IDS.map((team) => (
              <div key={team} data-grupo-equipo={team} style={{ "--equipo": EQUIPO[team].color } as CSSProperties}>
                <h4 className="jg-sf">{GRUPO_TEAM_NAMES[team]}</h4>
                <ul>
                  {people.map((person, index) =>
                    teams[index] === team ? (
                      <li key={person.name}>
                        <button type="button" className="jg-press" aria-label={`Pasar a ${person.name} a ${GRUPO_TEAM_NAMES[team === "naranja" ? "azul" : "naranja"]}`} onClick={() => switchTeam(index)}>
                          <Monstruito critter={person.critter} seat={index} />
                          <span>{person.name}</span>
                        </button>
                      </li>
                    ) : null,
                  )}
                </ul>
                {teams.includes(team) ? null : <p>Pasa a alguien a este equipo.</p>}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <h3>Categorías, una cada 10 películas</h3>
      <div className="jg-categorias">
        {GRUPO_CATEGORY_IDS.map((id) => (
          <button key={id} type="button" className="jg-press" aria-pressed={categories.includes(id)} aria-label={GRUPO_CATEGORIES[id].label} onClick={() => toggle(id)} data-grupo-cat={id}>
            <Ic name={id} />
            {CORTAS[id] ?? GRUPO_CATEGORIES[id].label}
          </button>
        ))}
      </div>

      <div className="jg-filas">
        <div className="jg-fila">
          <span>Duración</span>
          <Opciones label="Duración" value={length} options={DURACIONES} onChange={setLength} />
        </div>
        <div className="jg-fila">
          <span>Películas</span>
          <Opciones label="Películas" value={fame} options={PELICULAS} onChange={setFame} />
        </div>
        <div className="jg-fila">
          <span>Tiempo</span>
          <Opciones label="Tiempo por jugada" value={String(timer)} options={TIEMPOS} onChange={(value) => setTimer(settleTimer(Number(value)))} />
        </div>
      </div>
      <p className="jg-reglas-nota">{lengthLine({ categories, length })}</p>
    </section>
  );

  const start = (
    <button
      type="button"
      className="jg-cristal jg-press"
      disabled={starting || !canStart}
      onClick={() => onStart({ names, critters: people.map((person) => person.critter), categories, length, fame, timer, mode: chosenMode, teams: chosenMode === "equipos" ? teams : undefined })}
      data-grupo="empezar"
    >
      {starting ? "Barajando películas…" : "Empezar la partida"}
      {starting ? null : <Ic name="sig" />}
    </button>
  );
  const tele = (
    <p className="jg-montaje-tele">
      <Ic name="tv" size={ancho ? 22 : 18} />
      <span>
        {ancho ? "Comparte esta pantalla a la tele: AirPlay, Chromecast o un cable" : "Se ve mejor compartido a la tele"}
        {/* The same game in a room (FIL-124): a shared screen and a phone per person. */}
        {" · "}
        <Link href={MAYOR_SALA_PATH} data-grupo="a-sala">
          {ancho ? "o cada quien con su teléfono" : "o con teléfonos"}
        </Link>
      </span>
    </p>
  );
  const problem = error ? (
    <p role="alert" className="jg-error">
      {error}
    </p>
  ) : null;

  return (
    <div className={cn("jg-montaje", ancho && "jg-montaje--ancho")} data-grupo="preparar" data-step={ancho ? "todo" : step}>
      <Elenco critters={people.map((person) => person.critter)} />
      <header>
        {ancho || step === 1 ? (
          <Link href={JUEGOS_PATH} aria-label="Volver a Extras">
            <Ic name="atras" size={24} />
          </Link>
        ) : (
          <button type="button" aria-label="Volver a las butacas" onClick={() => setStep(1)}>
            <Ic name="atras" size={24} />
          </button>
        )}
        {ancho || step === 1 ? <span>Mayor o menor en grupo</span> : <h1 className="jg-sf">¿Cómo se juega?</h1>}
      </header>
      <main>
        {ancho || step === 1 ? gente : null}
        {ancho || step === 2 ? reglas : null}
      </main>
      <footer>
        {ancho ? (
          <>
            {problem ?? tele}
            {start}
          </>
        ) : step === 1 ? (
          <>
            {tele}
            <button type="button" className="jg-cristal jg-press" disabled={count === 0} onClick={() => setStep(2)} data-grupo="siguiente-paso">
              Elegir cómo se juega
              <Ic name="sig" />
            </button>
          </>
        ) : (
          <>
            {problem}
            {start}
          </>
        )}
      </footer>
      {choosing && picked ? (
        <ElegirMonstruito
          name={picked.name}
          seat={at}
          value={picked.critter}
          taken={new Map(people.filter((person) => person !== picked).map((person) => [person.critter, person.name]))}
          onPick={(critter) => setPeople(people.map((person) => (person === picked ? { ...person, critter } : person)))}
          onClose={() => {
            setChoosing(false);
            setSelected(null);
          }}
        />
      ) : null}
    </div>
  );
};
