"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { answerCuadriculaCell } from "@/app/actions/diarias";
import { DiariaTitleSearch } from "@/components/juegos/DiariaTitleSearch";
import { Encabezado } from "@/components/juegos/piezas/Encabezado";
import { PosterImage } from "@/components/PosterImage";
import { TmdbPersonAvatar } from "@/components/TmdbPersonAvatar";
import { cn } from "@/lib/cn";
import { CUADRICULA_CELLS, RARITY_MIN_PLAYERS } from "@/lib/juegos/diarias/cuadricula";
import type { TitleGuess } from "@/lib/juegos/diarias/core";
import type { CuadriculaView } from "@/lib/juegos/diarias/cuadricula-store";
import { showActionError } from "@/lib/toast-alerts";
import { buttonClass, focusRing } from "@/lib/ui";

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
  <div className="grid grid-cols-[4.375rem_repeat(3,minmax(0,1fr))] gap-2" data-cuadricula="cuadricula">
    <span />
    {view.cols.map((col) => (
      <span key={col.label} className="flex min-h-10 items-center justify-center px-0.5 text-center text-xs font-semibold leading-tight text-fog">
        {col.label}
      </span>
    ))}
    {view.rows.map((row, rowIndex) => (
      <Fragment key={row.name}>
        <span className="flex min-w-0 flex-col items-center justify-center gap-1 text-center text-xs font-semibold leading-tight text-paper" data-cuadricula="persona">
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
                className="relative aspect-[2/3] overflow-hidden rounded-[0.875rem] border border-line"
                aria-label={`${label}: ${cell.film.name}${cell.film.rarity != null ? `, ${cell.film.rarity} % la eligió` : ""}`}
                data-cuadricula-casilla={cell.index}
              >
                <PosterImage name={cell.film.name} posterPath={cell.film.posterPath} sizes="90px" tmdbSize="w185" ratio="fill" />
                {cell.film.rarity != null ? (
                  <span className="absolute bottom-1.5 left-1.5 flex h-[1.375rem] items-center rounded-full bg-canvas/85 px-[7px] text-xs font-semibold tabular-nums text-star" data-cuadricula="rareza-casilla">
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
                "grid aspect-[2/3] place-items-center rounded-[0.875rem]",
                active ? "border-2 border-accent bg-accent/10 text-accent" : "border border-line bg-well text-faint",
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
              className="grid aspect-[2/3] place-items-center rounded-[0.875rem] border border-dashed border-line text-fog"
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
    <div className="flex flex-col gap-1.5 rounded-[1.375rem] border border-line bg-surface px-3 py-2.5" data-cuadricula="rareza">
      <div className="flex items-center justify-between gap-3">
        <b className="text-[15px] font-semibold text-paper">Tu rareza</b>
        {view.rarity != null ? (
          <span className="font-serif text-xl font-semibold tabular-nums text-star">{view.rarity}</span>
        ) : (
          <span className="text-sm font-semibold text-fog">Pocos datos</span>
        )}
      </div>
      {view.rarity != null ? (
        <span className="h-1.5 overflow-hidden rounded-full bg-chrome" role="img" aria-label={`${view.rarity} de ${max}`}>
          <b className="block h-full rounded-full bg-star" style={{ width: `${Math.min(100, (view.rarity / max) * 100)}%` }} />
        </span>
      ) : null}
      <p className="text-xs leading-snug text-fog">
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
    <span className="flex shrink-0 flex-col items-end gap-[5px]" data-cuadricula="intentos">
      <span className="flex gap-1" role="img" aria-label={`${words[0]!.toUpperCase()}${words.slice(1)} de ${max}`}>
        {Array.from({ length: max }, (_, index) => (
          <i key={index} className={cn("size-2 rounded-full", index < tries ? "bg-line" : "bg-star")} />
        ))}
      </span>
      <span className="text-xs text-fog" aria-hidden="true">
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
  const router = useRouter();
  const [view, setView] = useState(initialView);
  const [cell, setCell] = useState<number | null>(initialCell != null && initialView.cells[initialCell]?.film === null ? initialCell : null);
  const [pending, setPending] = useState(false);
  const [last, setLast] = useState<{ ok: boolean; text: string } | null>(null);

  const targetRow = cell == null ? null : view.rows[Math.floor(cell / 3)]!;
  const targetCol = cell == null ? null : view.cols[cell % 3]!;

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
        setLast({ ok: outcome.correct, text: outcome.correct ? `¡Sí! ${guess.name} entra.` : `${guess.name} no va ahí. Se gasta un intento.` });
        setView(outcome.view);
        if (outcome.correct) setCell(null);
      })
      .catch(() => showActionError({ title: "No se pudo enviar", description: "Revisa tu conexión e intenta otra vez." }))
      .finally(() => setPending(false));
  };

  return (
    <div className="flex flex-1 flex-col gap-3" data-cuadricula="juego">
      <Encabezado
        titulo="La cuadrícula"
        detalle={`n.º ${view.number}`}
        derecha={view.finished ? `${view.score} de 9` : <TriesLeft tries={view.tries} max={view.maxTries} />}
      />
      <CuadriculaGrid view={view} selected={cell} onPick={view.finished ? undefined : (index) => setCell(index)} />
      {last ? (
        <p className={cn("rounded-xl px-3 py-2 text-sm font-semibold", last.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger")} role="status" data-cuadricula="aviso">
          {last.text}
        </p>
      ) : null}
      {view.finished ? (
        <>
          <div className="flex-1" />
          <button type="button" onClick={() => router.refresh()} className={buttonClass({ variant: "primary", size: "lg", className: "w-full" })} autoFocus>
            Ver resultado
          </button>
        </>
      ) : (
        <>
          {targetRow && targetCol ? (
            <div className="flex flex-col gap-2.5 rounded-[1.375rem] border border-accent/40 bg-accent/[0.06] p-3" data-cuadricula="elegida">
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border border-line bg-chrome pl-1 pr-2.5 text-xs font-semibold text-paper">
                  <TmdbPersonAvatar personId={targetRow.id} name={targetRow.name} profilePath={targetRow.profilePath ?? null} size={24} />
                  <span className="truncate">{targetRow.name}</span>
                </span>
                <span className="inline-flex h-7 items-center rounded-full border border-line bg-chrome px-2.5 text-xs font-semibold text-paper">{targetCol.label}</span>
              </div>
              <DiariaTitleSearch
                key={cell}
                placeholder="Una película que cumpla las dos"
                label={`Película de ${targetRow.name}: ${targetCol.label}`}
                disabled={pending}
                onPick={send}
              />
            </div>
          ) : (
            <p className="rounded-[1.375rem] border border-dashed border-line px-3.5 py-3 text-sm text-fog">Toca una casilla vacía para responder.</p>
          )}
          <RarityPanel view={view} />
        </>
      )}
    </div>
  );
};
