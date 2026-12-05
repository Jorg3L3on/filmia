"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { answerRepartoTry } from "@/app/actions/diarias";
import { DiariaTitleSearch } from "@/components/juegos/DiariaTitleSearch";
import { LensChip, MayorTopBar } from "@/components/juegos/MayorGame";
import { TmdbPersonAvatar } from "@/components/TmdbPersonAvatar";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import type { TitleGuess } from "@/lib/juegos/diarias/core";
import { REPARTO_CAST, repartoAttempt, repartoPoints } from "@/lib/juegos/diarias/reparto";
import type { RepartoView } from "@/lib/juegos/diarias/reparto-store";
import { showActionError } from "@/lib/toast-alerts";
import { buttonClass } from "@/lib/ui";

const AVATAR = 76;

const StarIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-7">
    <path d="M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.5L12 16l-5 2.9 1.2-5.5L4 9.6l5.6-.6z" />
  </svg>
);

/**
 * The cast as six faces in a 3 × 2 grid (FIL-I57-3, board J-3-reparto): the uncovered people with
 * photo (initials without one), name and character, the newest ringed; then the covered slots as
 * numbered dashed circles, the next one saying it opens with another miss and the last one a star
 * for the lead. Names take two lines at most so long or non-Latin names never break the grid.
 */
export const RepartoCast = ({ view, fresh = false }: { view: RepartoView; fresh?: boolean }) => {
  const slots = Math.max(REPARTO_CAST, view.cast.length + view.hidden);
  return (
    <ol className="grid grid-cols-3 gap-x-2 gap-y-4" aria-label="Reparto" data-reparto="reparto">
      {view.cast.map((person, index) => {
        const newest = fresh && index === view.cast.length - 1 && !view.finished && index > 0;
        return (
          <li key={person.id} className="flex min-w-0 flex-col items-center gap-1.5 text-center text-[13px] leading-tight" data-reparto="persona">
            <TmdbPersonAvatar
              personId={person.id}
              name={person.name}
              profilePath={person.profilePath ?? null}
              size={AVATAR}
              className={newest ? "!ring-2 !ring-star ring-offset-2 ring-offset-canvas" : undefined}
            />
            <b className="line-clamp-2 w-full break-words font-semibold text-paper">{person.name}</b>
            {newest ? (
              <span className="text-xs font-semibold text-star">nueva pista</span>
            ) : person.character ? (
              <span className="line-clamp-1 w-full break-words text-xs text-fog">{person.character}</span>
            ) : null}
          </li>
        );
      })}
      {Array.from({ length: slots - view.cast.length }, (_, index) => {
        const position = view.cast.length + index + 1;
        const lead = position === slots;
        const label = lead ? "Quien protagoniza, al final" : index === 0 ? "Se destapa con otro fallo" : "Tapado";
        return (
          <li key={`tapado-${position}`} className="flex min-w-0 flex-col items-center gap-1.5 text-center text-xs leading-tight text-fog" data-reparto="tapado">
            <span
              className="grid shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line bg-well font-serif text-[1.75rem] font-semibold text-fog/70"
              style={{ width: AVATAR, height: AVATAR }}
              aria-hidden="true"
            >
              {lead ? <StarIcon /> : position}
            </span>
            <span className="line-clamp-2 w-full">{label}</span>
          </li>
        );
      })}
    </ol>
  );
};

/** One dot per try: spent ones dim, the ones left in gold. */
const TryDots = ({ used, total }: { used: number; total: number }) => {
  const left = Math.max(0, total - used);
  return (
    <span className="flex gap-1" role="img" aria-label={left === 1 ? "Queda 1 intento" : `Quedan ${left} intentos`} data-reparto="puntos">
      {Array.from({ length: total }, (_, index) => (
        <i key={index} className={cn("size-2 rounded-full", index < used ? "bg-line" : "bg-star")} />
      ))}
    </span>
  );
};

/**
 * Reparto misterioso's play screen (board J-3-reparto): the six faces, the wrong guesses and the
 * title search. The chip says what a hit is worth now and «Otra pista» what it will be worth after.
 * When the partida ends, «Ver resultado» refreshes the page into the answer and the day table.
 */
export const RepartoGame = ({ initialView }: { initialView: RepartoView }) => {
  const router = useRouter();
  const [view, setView] = useState(initialView);
  const [pending, setPending] = useState(false);
  const [fresh, setFresh] = useState(false);

  const send = (guess: TitleGuess | null) => {
    if (pending || view.finished) return;
    setPending(true);
    answerRepartoTry(view.partidaId, view.step, guess)
      .then((outcome) => {
        if (!outcome.ok) {
          if (outcome.view) setView(outcome.view);
          showActionError({ title: outcome.error });
          return;
        }
        setFresh(!outcome.correct);
        setView(outcome.view);
      })
      .catch(() => showActionError({ title: "No se pudo enviar", description: "Revisa tu conexión e intenta otra vez." }))
      .finally(() => setPending(false));
  };

  const attempt = repartoAttempt(view);
  const lastTry = view.tries + 1 >= view.maxTries;

  return (
    <div className="flex flex-1 flex-col gap-3" data-reparto="juego">
      <MayorTopBar
        eyebrow={`n.º ${view.number}`}
        title="Reparto misterioso"
        backHref={JUEGOS_PATH}
        chip={view.finished ? null : <LensChip>Vale {repartoPoints(attempt)}</LensChip>}
      />
      <div className="flex h-6 items-center justify-between px-1 text-xs text-fog">
        <span className="tabular-nums">
          Intento <b className="font-semibold text-paper">{attempt}</b> de {view.maxTries}
        </span>
        <TryDots used={view.tries} total={view.maxTries} />
      </div>
      {view.finished ? (
        <>
          <p className={cn("rounded-xl px-3 py-2 text-sm font-semibold", view.solved ? "bg-success/10 text-success" : "bg-danger/10 text-danger")} role="status">
            {view.solved ? `¡Era ${view.answer?.name ?? "esa"}!` : `Era ${view.answer?.name ?? "otra"}.`}
          </p>
          <RepartoCast view={view} />
          <div className="flex-1" />
          <button type="button" onClick={() => router.refresh()} className={buttonClass({ variant: "primary", size: "lg", className: "w-full" })} autoFocus>
            Ver resultado
          </button>
        </>
      ) : (
        <>
          <p className="px-1 text-[15px] text-fog">¿En qué película salen? Empiezan los menos conocidos.</p>
          <div className="pt-1">
            <RepartoCast view={view} fresh={fresh} />
          </div>
          {view.misses.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Lo que no era" data-reparto="fallos">
              {view.misses.map((name, index) => (
                <li
                  key={`${name}-${index}`}
                  className="inline-flex h-[1.875rem] max-w-full items-center gap-1.5 rounded-full border border-danger/40 bg-danger/10 px-2.5 text-[13px] text-danger"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden="true" className="size-3 shrink-0">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                  <s className="truncate decoration-[1.5px]">{name}</s>
                </li>
              ))}
            </ul>
          ) : null}
          <DiariaTitleSearch placeholder="¿Qué película es?" disabled={pending} onPick={send} />
          <div className="flex-1" />
          <button
            type="button"
            disabled={pending}
            onClick={() => send(null)}
            className={buttonClass({ variant: "secondary", size: "lg", className: "w-full gap-1.5" })}
            data-reparto="pista"
          >
            {lastTry ? (
              "No sé, ver cuál era"
            ) : (
              <>
                Otra pista<span className="font-normal text-fog">· valdrá {repartoPoints(view.tries + 2)}</span>
              </>
            )}
          </button>
        </>
      )}
    </div>
  );
};
