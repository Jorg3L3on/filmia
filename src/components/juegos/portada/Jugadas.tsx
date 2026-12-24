"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { jugarEnExtras } from "@/app/actions/extras";
import { DiariaTitleSearch } from "@/components/juegos/DiariaTitleSearch";
import { Trazo } from "@/components/juegos/portada/Trazos";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { gapLabel } from "@/lib/juegos/diarias/linea";
import { MAYOR_LENSES } from "@/lib/juegos/mayor/core";
import { PREGUNTA, unitsOf } from "@/lib/juegos/mayor/texto";
import type { CuadriculaView } from "@/lib/juegos/diarias/cuadricula-store";
import type { DetalleView } from "@/lib/juegos/diarias/detalle-store";
import type { LineaView } from "@/lib/juegos/diarias/linea-store";
import type { RepartoView } from "@/lib/juegos/diarias/reparto-store";
import type { MayorView } from "@/lib/juegos/mayor/store";
import type { DiariaPortada } from "@/lib/juegos/portada-diarias";
import type { JugadaResultado } from "@/lib/juegos/portada-jugada";
import { tmdbProfileUrl } from "@/lib/tmdb-images";
import { showActionError } from "@/lib/toast-alerts";

type Bien = Extract<JugadaResultado, { ok: true }>;
type Datos = Pick<DiariaPortada, "id" | "name" | "href" | "number" | "state" | "done" | "steps">;
type Props<V> = { diaria: Datos; day: string; view: V };

/**
 * The move made on the card. The view it was made on stays on screen with its answer even if the page
 * reads itself again; a refused move (another tab, past midnight) asks for the page as it stands now.
 */
const useJugada = <V,>(id: string, day: string, view: V) => {
  const router = useRouter();
  const [hecha, setHecha] = useState<{ view: V; jugada: unknown; res: Bien } | null>(null);
  const [pending, setPending] = useState(false);
  const jugar = async (step: number, jugada: unknown) => {
    if (pending || hecha) return;
    setPending(true);
    try {
      const res = await jugarEnExtras(id, day, step, jugada);
      if (res.ok) setHecha({ view, jugada, res });
      else {
        showActionError({ title: res.error });
        router.refresh();
      }
    } catch {
      showActionError({ title: "Sin conexión", description: "No se guardó tu respuesta. Vuelve a intentarlo." });
    } finally {
      setPending(false);
    }
  };
  return { shown: hecha?.view ?? view, res: hecha?.res ?? null, jugada: hecha?.jugada, pending, jugar };
};

/** What the game is, its question (or how the move went) and the way on. */
const Pie = ({ diaria, extra, dice, res, children }: { diaria: Datos; extra?: string; dice: string; res?: Bien | null; children: ReactNode }) => (
  <div className="ex-pie">
    <div className="ex-pie-dice">
      <p className="ex-num">
        {diaria.name}{" "}
        <span>
          n.º {diaria.number}
          {extra ? ` · ${extra}` : ""}
        </span>
      </p>
      <h2 id="ex-hoy" className="ex-sf" aria-live="polite" data-extras="dice">
        {res ? res.dice : dice}
      </h2>
    </div>
    <div className="ex-pie-accion">{res ? <Seguir href={diaria.href} label={res.sigue} focus /> : children}</div>
  </div>
);

/** `focus`: the control the person just used is gone, so the keyboard goes on from here. */
const Seguir = ({ href, label, focus = false }: { href: string; label: string; focus?: boolean }) => (
  <Link href={href} className="ex-cristal ex-boton ex-toca" ref={focus ? (link) => link?.focus({ preventScroll: true }) : undefined} data-extras="seguir">
    {label}
    <Trazo name="sig" size={18} />
  </Link>
);

const seguirA = (diaria: Datos) => `Seguir, van ${diaria.done} de ${diaria.steps}`;
const A_MEDIAS = "a medias";
const medio = (name: string) => (name.length > 20 ? "" : undefined);

export const JugadaMayor = ({ diaria, day, view }: Props<MayorView>) => {
  const { shown, res, pending, jugar } = useJugada("mayor", day, view);
  const step = shown.step;
  if (!step) return null;
  const ask = PREGUNTA[shown.lens];
  const single = MAYOR_LENSES[shown.lens].shape === "single";
  const from = unitsOf(shown.lens, step.left.value);
  const to = res?.valor ? unitsOf(shown.lens, res.valor) : null;
  const arriba = from != null && to != null && to > from ? "" : undefined;
  const largo = (text: string) => (text.length >= 5 ? "8" : text.length === 4 ? "4" : undefined);
  const dato = shown.lens === "critica" ? "crítica contra público" : ask.dato.charAt(0).toLowerCase() + ask.dato.slice(1);
  const rest = shown.total - step.index;
  return (
    <section aria-labelledby="ex-hoy" className="ex-juego is-duelo" data-extras="jugada" data-juego="mayor">
      <div className="ex-arte ex-duelo">
        <div className={cn("ex-duelo-foto", single && "is-sola")} aria-hidden="true">
          <PosterImage name="" posterPath={step.left.posterPath} ratio="fill" responsive sizes={single ? "100vw" : "50vw"} priority />
        </div>
        {single ? null : (
          <div className="ex-duelo-foto" aria-hidden="true">
            <PosterImage name="" posterPath={step.right.posterPath} ratio="fill" responsive sizes="50vw" priority />
          </div>
        )}
        <i className="ex-duelo-velo" aria-hidden="true" />
        {res ? <i className="ex-duelo-sombra" aria-hidden="true" data-arriba={arriba} /> : null}
        <i className="ex-raya" style={{ top: "var(--l)", left: 0, width: "50%" }} aria-hidden="true" />
        <i className="ex-raya is-apuesta" style={{ top: "var(--l)", left: "50%", width: "50%" }} aria-hidden="true" />
        <p className="ex-duelo-valor ex-sf ex-num" data-largo={largo(step.left.value)}>
          {step.left.value}
        </p>
        <p className="ex-duelo-nombre ex-sf" data-medio={single ? undefined : medio(step.left.name)}>
          {single ? "Público en IMDb" : step.left.name}
        </p>
        <p className="ex-duelo-nombre is-oculto ex-sf" data-medio={single ? undefined : medio(step.right.name)}>
          {single ? "Crítica" : step.right.name}
        </p>
        {res ? (
          <p className="ex-duelo-valor is-oculto ex-sf ex-num ex-sale" data-largo={largo(res.valor ?? "")} data-arriba={arriba} data-tono={res.correct ? "bien" : "mal"} data-extras="valor">
            {res.valor}
            <span className="ex-marca">
              <Trazo name={res.correct ? "ok" : "x"} size={22} />
            </span>
          </p>
        ) : (
          (["mayor", "menor"] as const).map((guess) => (
            <button
              key={guess}
              type="button"
              disabled={pending}
              onClick={() => void jugar(step.index, guess)}
              className={cn("ex-vidrio is-jugada ex-boton ex-duelo-boton ex-toca", guess === "mayor" ? "is-mas" : "is-menos")}
            >
              <Trazo name={guess === "mayor" ? "mas" : "menos"} size={21} />
              {guess === "mayor" ? ask.mas : ask.menos}
            </button>
          ))
        )}
      </div>
      <Pie diaria={diaria} extra={dato} res={res} dice={single ? `¿La crítica le puso a ${step.right.name} más o menos que el público?` : ask.pregunta(step.left.name)}>
        <p>{step.index === 0 ? "Contesta y ya empezaste. Son diez." : rest === 1 ? "Es la última." : `Van ${step.index}. Te quedan ${rest}.`}</p>
      </Pie>
    </section>
  );
};

export const JugadaLinea = ({ diaria, day, view }: Props<LineaView>) => {
  const { shown, res, jugada, pending, jugar } = useJugada("linea", day, view);
  if (!shown.card) return null;
  const half = diaria.state === "half" && !res;
  // Half way the line may hold up to eight films: the card shows its ends, and the middle where it fits.
  const middle = shown.line.length > 2 ? shown.line[Math.floor(shown.line.length / 2)] : undefined;
  const line = half && shown.line.length > 1 ? [shown.line[0]!, ...(middle ? [middle] : []), shown.line.at(-1)!] : shown.line.slice(0, 1);
  const hueco = (gap: number, extra?: string) => {
    if (half) return <span key={`h${gap}`} className={cn("ex-hueco", extra)} aria-hidden="true"><Trazo name="plus" size={21} /></span>;
    const puesta = res && jugada === gap ? (res.correct ? "bien" : "mal") : undefined;
    return (
      <button key={`h${gap}`} type="button" className="ex-hueco ex-toca" disabled={pending || !!res} aria-label={gapLabel(shown.line, gap)} data-puesta={puesta} onClick={() => void jugar(shown.step, gap)}>
        <Trazo name={puesta === "bien" ? "ok" : puesta === "mal" ? "x" : "plus"} size={21} />
      </button>
    );
  };
  return (
    <section aria-labelledby="ex-hoy" className="ex-juego" data-extras="jugada" data-juego="linea">
      <div className="ex-arte ex-linea">
        <div className="ex-linea-carta">
          <span className="ex-poster">
            <PosterImage name="" posterPath={shown.card.posterPath} ratio="fill" sizes="112px" priority />
          </span>
          <p className="ex-sf">{shown.card.name}</p>
        </div>
        <div className="ex-linea-fila">
          <i className="ex-raya" aria-hidden="true" />
          {hueco(0)}
          {line.map((film, index) => {
            const extra = line.length === 3 && index === 1 ? "ex-solo-ancho" : undefined;
            return (
              <Fragment key={film.year}>
                <div className={extra}>
                  <span className="ex-poster block">
                    <PosterImage name={film.name} posterPath={film.posterPath} ratio="fill" sizes="78px" tmdbSize="w185" />
                  </span>
                  <p className="ex-sf ex-num">{film.year}</p>
                </div>
                {hueco(index + 1, extra)}
              </Fragment>
            );
          })}
        </div>
      </div>
      <Pie diaria={diaria} extra={half ? A_MEDIAS : undefined} res={res} dice="¿Dónde va?">
        {half ? <Seguir href={diaria.href} label={seguirA(diaria)} /> : <p>Toca su hueco. Son ocho, con tres vidas.</p>}
      </Pie>
    </section>
  );
};

export const JugadaDetalle = ({ diaria, day, view }: Props<DetalleView>) => {
  const { shown, res, pending, jugar } = useJugada("detalle", day, view);
  if (shown.current == null) return null;
  const poster = shown.posters[shown.current]!;
  const src = recorteSrc(shown, day);
  return (
    <section aria-labelledby="ex-hoy" className="ex-juego" data-extras="jugada" data-juego="detalle">
      <div className="ex-arte">
        <div className="ex-recorte">
          {/* eslint-disable @next/next/no-img-element -- server-cut crops, private and never optimized. */}
          <img src={src} alt="" aria-hidden="true" className="is-fondo" />
          {res?.posterPath ? (
            <span className="ex-poster ex-sale">
              <PosterImage name="" posterPath={res.posterPath} ratio="fill" sizes="200px" />
            </span>
          ) : (
            <img src={src} alt="Recorte del póster que hay que adivinar" />
          )}
          {/* eslint-enable @next/next/no-img-element */}
          {res ? null : <span className="ex-estado ex-num">{`Póster ${poster.index + 1} de ${shown.posters.length}, paso ${poster.level}`}</span>}
        </div>
      </div>
      <Pie diaria={diaria} extra={diaria.state === "half" && !res ? A_MEDIAS : undefined} res={res} dice="¿Qué película es?">
        <DiariaTitleSearch placeholder="Escribe el título" disabled={pending} onPick={(guess) => void jugar(shown.step, guess)} />
      </Pie>
    </section>
  );
};

/** The crop on screen: the person's own once they started, the round's first one before that. */
export const recorteSrc = (view: DetalleView, day: string) => {
  const poster = view.posters[view.current ?? 0]!;
  return view.partidaId ? `/extras/detalle/recorte/${view.partidaId}?p=${poster.index}&n=${poster.level}` : `/extras/detalle/recorte/hoy?dia=${day}`;
};

const Cara = ({ person }: { person: { name: string; profilePath?: string | null } }) => (
  <span className="ex-cara">
    <PosterImage name={person.name} posterPath={tmdbProfileUrl(person.profilePath, "h632")} ratio="fill" sizes="154px" />
  </span>
);

export const JugadaReparto = ({ diaria, day, view }: Props<RepartoView>) => {
  const { shown, res, pending, jugar } = useJugada("reparto", day, view);
  const last = shown.cast.at(-1);
  if (!last) return null;
  return (
    <section aria-labelledby="ex-hoy" className="ex-juego" data-extras="jugada" data-juego="reparto">
      <div className="ex-arte ex-reparto">
        <Cara person={last} />
        <p className="ex-sf">{last.name}</p>
        <div className="ex-reparto-fila" role="img" aria-label={`Quedan ${shown.hidden} personas del reparto por descubrir`}>
          {shown.cast.slice(0, -1).map((person) => (
            <Cara key={person.id} person={person} />
          ))}
          {Array.from({ length: shown.hidden }, (_, index) => (
            <span key={`t${index}`} className="ex-tapada ex-sf">
              ?
            </span>
          ))}
        </div>
      </div>
      <Pie diaria={diaria} extra={diaria.state === "half" && !res ? A_MEDIAS : undefined} res={res} dice={shown.cast.length === 1 ? "¿En qué película sale?" : "¿En qué película salen?"}>
        <DiariaTitleSearch placeholder="Escribe el título" disabled={pending} onPick={(guess) => void jugar(shown.step, guess)} />
      </Pie>
    </section>
  );
};

/** La cuadrícula: a tapped cell opens the game with that cell chosen; the answer needs the whole grid. */
export const JugadaCuadricula = ({ diaria, view }: { diaria: Datos; view: CuadriculaView }) => (
  <section aria-labelledby="ex-hoy" className="ex-juego" data-extras="jugada" data-juego="cuadricula">
    <div className="ex-arte" style={{ display: "grid" } satisfies CSSProperties}>
      <div className="ex-rejilla">
        <span style={{ height: "auto" }} />
        {view.cols.map((col) => (
          <p key={col.label} data-col="">
            {col.label}
          </p>
        ))}
        {view.rows.map((row, at) => (
          <Fragment key={row.id}>
            <p>{row.name}</p>
            {view.cols.map((col, colAt) => {
              const cell = view.cells[at * 3 + colAt]!;
              return cell.film ? (
                <span key={col.label} className="ex-poster" role="img" aria-label={`${row.name}, ${col.label}: ${cell.film.name}`}>
                  <PosterImage name={cell.film.name} posterPath={cell.film.posterPath} ratio="fill" sizes="120px" tmdbSize="w185" />
                </span>
              ) : (
                <Link key={col.label} href={`${diaria.href}?casilla=${cell.index}`} className="ex-hueco ex-toca" aria-label={`${row.name}, ${col.label}: vacía`}>
                  <Trazo name="plus" />
                </Link>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
    <Pie diaria={diaria} extra={diaria.state === "half" ? A_MEDIAS : undefined} dice="Elige una casilla">
      {diaria.state === "half" ? <Seguir href={diaria.href} label={seguirA(diaria)} /> : <p>Nueve intentos para llenar las nueve.</p>}
    </Pie>
  </section>
);
