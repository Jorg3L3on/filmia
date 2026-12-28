"use client";

import { Fragment, useEffect, useRef, useState, type FocusEvent } from "react";
import { answerCuadriculaCell } from "@/app/actions/diarias";
import { DiariaTitleSearch } from "@/components/juegos/DiariaTitleSearch";
import { Encabezado } from "@/components/juegos/piezas/Encabezado";
import { VerResultado } from "@/components/juegos/VerResultado";
import { PosterImage } from "@/components/PosterImage";
import { TmdbPersonAvatar } from "@/components/TmdbPersonAvatar";
import { cn } from "@/lib/cn";
import { CUADRICULA_CELLS, RARITY_MIN_PLAYERS } from "@/lib/juegos/diarias/cuadricula";
import type { TitleGuess } from "@/lib/juegos/diarias/core";
import type { CuadriculaView } from "@/lib/juegos/diarias/cuadricula-store";
import { dismissErrorToasts } from "@/lib/toast";
import { showActionError } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";
import "@/components/juegos/portada/extras.css";

const PlusIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true" className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

/**
 * The 3 × 3 grid (FIL-I57-4, board J-4-cuadricula): conditions on top, people with their photo on
 * the left. A solved cell shows its poster and, from five players up, the share of players who gave
 * the same film. With `onPick` the empty cells are buttons named by person and condition (the play
 * screen); without it the grid is read-only (the result).
 */
export const CuadriculaGrid = ({ view, selected, onPick }: { view: CuadriculaView; selected?: number | null; onPick?: (cell: number) => void }) => (
  <div className="ex-pieza ex-cuadri" data-cuadricula="cuadricula">
    <span />
    {view.cols.map((col) => (
      <span key={col.label} className="ex-cuadri-col">
        {col.label}
      </span>
    ))}
    {view.rows.map((row, rowIndex) => (
      <Fragment key={row.name}>
        <span className="ex-cuadri-fila" data-cuadricula="persona">
          <TmdbPersonAvatar personId={row.id} name={row.name} profilePath={row.profilePath ?? null} size={40} />
          <span className="line-clamp-3 w-full [overflow-wrap:anywhere]">{row.name}</span>
        </span>
        {[0, 1, 2].map((col) => {
          const cell = view.cells[rowIndex * 3 + col]!;
          const colLabel = view.cols[col]!.label;
          const label = `${row.name}, ${colLabel.charAt(0).toLowerCase()}${colLabel.slice(1)}`;
          if (cell.film) {
            return (
              <span
                key={col}
                role="img"
                className="ex-cuadri-casilla"
                aria-label={`${label}: ${cell.film.name}${cell.film.rarity != null ? `, ${cell.film.rarity} % la eligió` : ""}`}
                data-cuadricula-casilla={cell.index}
              >
                <PosterImage name={cell.film.name} posterPath={cell.film.posterPath} sizes="90px" tmdbSize="w185" ratio="fill" />
                {cell.film.rarity != null ? (
                  <span className="ex-cuadri-rareza ex-num" data-cuadricula="rareza-casilla">
                    {cell.film.rarity} %
                  </span>
                ) : null}
              </span>
            );
          }
          const active = selected === cell.index;
          return onPick && !view.finished ? (
            <button
              key={col}
              type="button"
              aria-pressed={active}
              aria-label={`${label}: ${active ? "casilla elegida" : "vacía"}`}
              onClick={() => onPick(cell.index)}
              className={cn(
                "ex-vidrio ex-cuadri-casilla ex-toca",
                active && "ex-elegida",
                focusRing,
              )}
              data-cuadricula-casilla={cell.index}
            >
              <PlusIcon className={active ? "size-6" : "size-[1.375rem]"} />
            </button>
          ) : (
            <span
              key={col}
              role="img"
              className="ex-cuadri-casilla is-vacia"
              aria-label={`${label}: vacía`}
              data-cuadricula-casilla={cell.index}
            >
              —
            </span>
          );
        })}
      </Fragment>
    ))}
  </div>
);

/** Rarity card: the total with a meter (out of 900, all nine cells empty), or «pocos datos» below five players. */
export const RarityPanel = ({ view }: { view: CuadriculaView }) => {
  const max = CUADRICULA_CELLS * 100;
  return (
    <div className="ex-pieza ex-panel is-texto flex flex-col gap-2" data-cuadricula="rareza">
      <div className="flex items-center justify-between gap-3">
        <b className="font-semibold text-white">Tu rareza</b>
        {view.rarity != null ? (
          <span className="ex-sf ex-num text-xl text-[#e2c47e]">{view.rarity}</span>
        ) : (
          <span className="ex-estado">Pocos datos</span>
        )}
      </div>
      {view.rarity != null ? (
        <span className="ex-medida" role="img" aria-label={`${view.rarity} de ${max}`}>
          <b style={{ width: `${Math.min(100, (view.rarity / max) * 100)}%` }} />
        </span>
      ) : null}
      <p className="ex-nota">
        {view.rarity != null
          ? "Menos es mejor: baja cuando eliges una que casi nadie eligió."
          : `La rareza sale cuando jueguen ${RARITY_MIN_PLAYERS} personas; hoy van ${view.players}.`}
      </p>
    </div>
  );
};

/** Nine dots, the spent ones dim, and «quedan N intentos» under them. */
const TriesLeft = ({ tries, max }: { tries: number; max: number }) => {
  const left = Math.max(0, max - tries);
  const words = left === 1 ? "queda 1 intento" : `quedan ${left} intentos`;
  return (
    <span className="ex-intentos" data-cuadricula="intentos">
      <span role="img" aria-label={`${words[0]!.toUpperCase()}${words.slice(1)} de ${max}`}>
        {Array.from({ length: max }, (_, index) => (
          <i key={index} data-gastado={index < tries ? "" : undefined} />
        ))}
      </span>
      <span aria-hidden="true">
        {words}
      </span>
    </span>
  );
};

/**
 * La cuadrícula's play screen (board J-4-cuadricula): tap an empty cell, then name a film that meets
 * both conditions, shown as chips over the search. Right or wrong spends one of nine tries; a film
 * already in another cell is refused without spending one. «Ver resultado» refreshes into the day table.
 */
export const CuadriculaGame = ({ initialView, initialCell = null }: { initialView: CuadriculaView; initialCell?: number | null }) => {
  const [view, setView] = useState(initialView);
  const [cell, setCell] = useState<number | null>(initialCell != null && initialView.cells[initialCell]?.film === null ? initialCell : null);
  const [pending, setPending] = useState(false);
  const [last, setLast] = useState<{ ok: boolean; text: string } | null>(null);

  const targetRow = cell == null ? null : view.rows[Math.floor(cell / 3)]!;
  const targetCol = cell == null ? null : view.cols[cell % 3]!;

  const elegida = useRef<HTMLDivElement>(null);
  // The cell just tapped shows its search under the grid, whole.
  useEffect(() => {
    elegida.current?.scrollIntoView({ block: "nearest" });
  }, [cell]);
  /** Writing takes the search to the top: its results need the room the keyboard leaves. */
  const sube = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement) event.currentTarget.scrollIntoView({ block: "start" });
  };

  const send = (guess: TitleGuess) => {
    if (cell == null || pending) return;
    setPending(true);
    answerCuadriculaCell(view.partidaId, view.step, cell, guess)
      .then((outcome) => {
        if (!outcome.ok) {
          if (outcome.view) setView(outcome.view);
          setLast({ ok: false, text: outcome.error });
          return;
        }
        dismissErrorToasts();
        setLast({ ok: outcome.correct, text: outcome.correct ? `¡Sí! ${guess.name} entra.` : `${guess.name} no va ahí. Se gasta un intento.` });
        setView(outcome.view);
        if (outcome.correct) setCell(null);
      })
      .catch(() => showActionError({ title: "No se pudo enviar", description: "Revisa tu conexión e intenta otra vez." }))
      .finally(() => setPending(false));
  };

  return (
    <div className="ex ex-pagina jg flex-1" data-tinte="cuadricula" data-cuadricula="juego">
      <div className="ex-ambiente" aria-hidden="true" />
      <Encabezado
        titulo="La cuadrícula"
        detalle={`n.º ${view.number}`}
        derecha={view.finished ? `${view.score} de 9` : <TriesLeft tries={view.tries} max={view.maxTries} />}
      />
      <CuadriculaGrid view={view} selected={cell} onPick={view.finished ? undefined : (index) => setCell(index)} />
      {last ? (
        <p className="ex-dicho" data-tono={last.ok ? undefined : "mal"} role="status" data-cuadricula="aviso">
          {last.text}
        </p>
      ) : null}
      {view.finished ? (
        <>
          <div className="flex-1" />
          <VerResultado autoFocus />
        </>
      ) : (
        <>
          {targetRow && targetCol ? (
            <div ref={elegida} className="ex-panel is-texto flex scroll-mt-4 flex-col gap-3" onFocus={sube} data-cuadricula="elegida">
              <div className="flex flex-wrap gap-2">
                <span className="ex-estado is-libre gap-1.5 !pl-1.5">
                  <TmdbPersonAvatar personId={targetRow.id} name={targetRow.name} profilePath={targetRow.profilePath ?? null} size={24} />
                  <span>{targetRow.name}</span>
                </span>
                <span className="ex-estado is-libre">{targetCol.label}</span>
              </div>
              <DiariaTitleSearch
                key={`${cell}-${view.step}`}
                placeholder="Escribe el título"
                label={`Película de ${targetRow.name}: ${targetCol.label}`}
                disabled={pending}
                onPick={send}
              />
            </div>
          ) : (
            <p className="ex-panel is-texto">Toca una casilla vacía para responder.</p>
          )}
          <RarityPanel view={view} />
        </>
      )}
    </div>
  );
};
