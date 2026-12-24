"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { placeLineaCard } from "@/app/actions/diarias";
import { Encabezado, Juego, Lavado } from "@/components/juegos/piezas/Encabezado";
import { Ic } from "@/components/juegos/piezas/Ic";
import { useSuena } from "@/components/juegos/piezas/Sonido";
import { PosterImage } from "@/components/PosterImage";
import { gapLabel } from "@/lib/juegos/diarias/linea";
import type { LineaView } from "@/lib/juegos/diarias/linea-store";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { showActionError } from "@/lib/toast-alerts";

/** The placed card stays on the line before the next one comes. */
const HOLD_MS = 2000;
const HOLD_MISS_MS = 2600;

type LineaCard = NonNullable<LineaView["card"]>;

const Vidas = ({ lives, max }: { lives: number; max: number }) => (
  <span className="jg-vidas" role="img" aria-label={`Te quedan ${lives} de ${max} vidas`} data-linea="vidas">
    {Array.from({ length: max }, (_, index) => (
      <svg key={`${index}${index < lives}`} viewBox="0 0 24 24" aria-hidden="true" data-viva={index < lives ? "true" : undefined}>
        <path d="M12 20.5s-8-5-8-11A4.5 4.5 0 0 1 12 6.6a4.5 4.5 0 0 1 8 2.9c0 6-8 11-8 11z" />
      </svg>
    ))}
  </span>
);

const Carta = ({ item, nueva = false }: { item: LineaView["line"][number]; nueva?: boolean }) => (
  <li className="jg-carta" data-ok={item.ok == null ? undefined : String(item.ok)} data-nueva={nueva ? "true" : undefined}>
    <span className={nueva ? "jg-estampa" : undefined}>
      <PosterImage name={item.name} posterPath={item.posterPath} ratio="fill" sizes="130px" tmdbSize="w342" />
    </span>
    <b className="jg-sf jg-num">{item.year}</b>
  </li>
);

/** The line as it ended: the films by year, the misplaced ones in red. */
export const LineaFinal = ({ line }: { line: LineaView["line"] }) => (
  <ol className="jg-linea-lista">
    {line.map((item) => (
      <li key={`${item.year}-${item.name}`}>
        <span className="jg-linea-mini">
          <PosterImage name={item.name} posterPath={item.posterPath} ratio="fill" sizes="44px" tmdbSize="w185" />
        </span>
        <span>
          <b>{item.name}</b>
          {item.ok === false ? <em>Costó una vida</em> : null}
        </span>
        <b className="jg-sf jg-num" data-ok={item.ok === false ? "false" : undefined}>
          {item.year}
        </b>
      </li>
    ))}
  </ol>
);

/**
 * Línea de tiempo (FIL-I54-2, drawn in FIL-I96 on the board «Línea»): the poster to place and, under it,
 * the line with a gap between every two films. Tapping a gap places it. The server says the year only
 * after that; a miss costs a life and the film goes to where it belonged.
 */
export const LineaGame = ({ initialView }: { initialView: LineaView }) => {
  const router = useRouter();
  const son = useSuena();
  const [view, setView] = useState(initialView);
  const [pending, setPending] = useState<number | null>(null);
  /** The card just placed, on screen until the next one comes. */
  const [last, setLast] = useState<{ card: LineaCard; year: number; correct: boolean } | null>(null);
  const timer = useRef<number | null>(null);
  const riel = useRef<HTMLOListElement>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const siguiente = () => {
    if (timer.current) window.clearTimeout(timer.current);
    setLast(null);
  };

  const place = (gap: number) => {
    const card = view.card;
    if (pending != null || last || !card) return;
    setPending(gap);
    son("toque");
    placeLineaCard(view.partidaId, view.step, gap)
      .then((outcome) => {
        if (!outcome.ok) {
          if (outcome.view) setView(outcome.view);
          showActionError({ title: outcome.error });
          return;
        }
        if (outcome.correct) son("acierto", { paso: Math.min(outcome.view.score, 6), k: 0 });
        else son("fallo", { k: 0 });
        setLast({ card, year: outcome.year, correct: outcome.correct });
        setView(outcome.view);
        if (!outcome.view.finished) timer.current = window.setTimeout(() => setLast(null), outcome.correct ? HOLD_MS : HOLD_MISS_MS);
      })
      .catch(() => showActionError({ title: "No se pudo colocar", description: "Revisa tu conexión e intenta otra vez." }))
      .finally(() => setPending(null));
  };

  // The line is wider than a phone after a few films: the new one comes to the middle.
  useEffect(() => {
    const list = riel.current;
    if (!list) return;
    const nueva = list.querySelector<HTMLElement>("[data-nueva]");
    if (nueva) list.scrollTo({ left: nueva.offsetLeft + nueva.offsetWidth / 2 - list.clientWidth / 2, behavior: "smooth" });
    else if (!last && list.scrollLeft === 0) list.scrollLeft = (list.scrollWidth - list.clientWidth) / 2;
  }, [last]);

  const card = last?.card ?? view.card;
  const asking = !last && view.card != null;
  const placed = view.line.length;
  const hueco = (index: number) =>
    asking ? (
      <li key={`hueco-${index}`} className="jg-hueco">
        <button type="button" className="jg-press" aria-label={gapLabel(view.line, index)} disabled={pending != null} onClick={() => place(index)} data-linea-hueco={index} data-elegido={pending === index ? "true" : undefined}>
          <span aria-hidden="true">
            <Ic name="plus" size={20} />
          </span>
        </button>
      </li>
    ) : null;

  return (
    <Juego className="jg-tiempo" data-linea="juego" data-estado={last ? (last.correct ? "acierto" : "fallo") : undefined}>
      <Lavado src={tmdbPosterUrl(card?.posterPath ?? view.line.at(-1)?.posterPath, "w185")} />
      <Encabezado titulo="Línea de tiempo" detalle={`n.º ${view.number}`} derecha={<Vidas lives={view.lives} max={view.maxLives} />} sonido />
      <main className="jg-tiempo-juego">
        {card ? (
          <section className="jg-tiempo-carta" data-linea="carta">
            <div className="jg-tiempo-poster" key={card.name}>
              <div className="jg-entra">
                <PosterImage name={card.name} posterPath={card.posterPath} responsive sizes="(orientation: landscape) 20vw, 50vw" priority />
              </div>
            </div>
            <div>
              <h2 className="jg-sf" data-largo={card.name.length > 20 ? "true" : undefined}>
                {card.name}
              </h2>
              <p aria-live="polite" data-linea="aviso">
                {last ? (last.correct ? `¡Bien! Es del ${last.year}` : `Ahí no, es del ${last.year}. Se va una vida`) : "¿Dónde va?"}
              </p>
            </div>
          </section>
        ) : null}
        <section className="jg-tiempo-linea" aria-label="La línea">
          <ol ref={riel} data-linea="linea" data-cartas={placed > 3 ? "muchas" : undefined}>
            {view.line.map((item, index) => (
              <Fragment key={`${item.year}-${item.name}`}>
                {hueco(index)}
                <Carta item={item} nueva={last != null && item.name === last.card.name && item.year === last.year} />
              </Fragment>
            ))}
            {hueco(placed)}
          </ol>
        </section>
        <footer className="jg-tiempo-pie">
          {view.finished || !card ? (
            <button type="button" onClick={() => router.refresh()} className="jg-cristal jg-press">
              Ver resultado
            </button>
          ) : last ? (
            <button type="button" onClick={siguiente} className="jg-vidrio jg-press">
              Siguiente película
            </button>
          ) : (
            <p>
              Toca su hueco. Un fallo cuesta una vida.{" "}
              <span>
                Película {view.cardNumber} de {view.total}
              </span>
            </p>
          )}
        </footer>
      </main>
    </Juego>
  );
};
