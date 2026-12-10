"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Avatar, Icon, RoundButton, Segmented } from "@/components/juegos/grupo/GrupoParts";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import {
  estimateMinutes,
  GRUPO_CATEGORIES,
  GRUPO_CATEGORY_IDS,
  GRUPO_MAX_PLAYERS,
  splitNames,
  type GrupoCategoryId,
  type GrupoFame,
  type GrupoLength,
  type GrupoSetup as Setup,
} from "@/lib/juegos/grupo/core";
import { hashSeed } from "@/lib/juegos/seed";
import { buttonClass, fieldClass, focusRing } from "@/lib/ui";

/**
 * Preparing a partida (FIL-I70-3, boards A-1-jugadores and A-2-partida): who plays, then how. The
 * group of the last partida comes back filled in. Phone-first; on a laptop it sits centered.
 */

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
  return minutes == null ? `${vueltas}: la terminas desde el engrane.` : `${vueltas} por las categorías, unos ${minutes} min.`;
};

const CategoryIcon = ({ id }: { id: GrupoCategoryId }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5">
    {id === "taquilla" ? (
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM13 5v2M13 17v2M13 11v2" />
    ) : id === "duracion" ? (
      <>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2 2M9 2h6" />
      </>
    ) : id === "oscares" ? (
      <path d="M6 9a6 6 0 0 0 12 0V3H6zM6 5H3.5a2.5 2.5 0 0 0 0 5H6M18 5h2.5a2.5 2.5 0 0 1 0 5H18M12 15v4M8 21h8" />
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
                    <Avatar id={`n:${name}`} name={name} className="size-9 text-[15px]" />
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
                      "flex min-h-[4.5rem] flex-col items-start justify-between gap-1.5 rounded-2xl border px-3 py-2.5 text-left transition-colors",
                      on ? "border-accent/60 bg-accent/10 text-paper" : "border-line bg-surface text-fog",
                      focusRing,
                    )}
                    data-grupo-cat={id}
                  >
                    <span className={cn("flex w-full items-center justify-between", on ? "text-accent" : "text-fog")}>
                      <CategoryIcon id={id} />
                      <span className={cn("grid size-5 place-items-center rounded-full border", on ? "border-accent bg-accent text-[#2a1206]" : "border-[#3a4452]")}>
                        {on ? <Icon name="check" className="size-3.5" /> : null}
                      </span>
                    </span>
                    <span className="text-[15px] font-semibold">{GRUPO_CATEGORIES[id].label}</span>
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
            disabled={starting}
            onClick={() => onStart({ names, categories, length, fame })}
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
