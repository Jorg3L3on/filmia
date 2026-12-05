"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { answerDetalleStep } from "@/app/actions/diarias";
import { DiariaTitleSearch } from "@/components/juegos/DiariaTitleSearch";
import { LensChip, MayorTopBar } from "@/components/juegos/MayorGame";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import type { TitleGuess } from "@/lib/juegos/diarias/core";
import { DETALLE_LEVELS, DETALLE_POSTERS, detallePoints } from "@/lib/juegos/diarias/detalle";
import type { DetallePosterView, DetalleView } from "@/lib/juegos/diarias/detalle-store";
import { showActionError } from "@/lib/toast-alerts";
import { buttonClass } from "@/lib/ui";

const XIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden="true" className="size-3 shrink-0">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

/**
 * The six-step scale (FIL-I57-1): each step's points (6 to 1), the spent ones dim red, the one in
 * play in gold, and above it what a hit is worth now.
 */
const Steps = ({ level }: { level: number }) => (
  <div className="flex flex-col gap-1.5" data-detalle="pasos">
    <div className="flex items-center justify-between text-xs">
      <span className="text-fog">Si aciertas ahora</span>
      <span className="font-semibold text-star">
        {detallePoints(level)} {detallePoints(level) === 1 ? "punto" : "puntos"}
      </span>
    </div>
    <div className="grid grid-cols-6 gap-[5px]" role="img" aria-label={`Paso ${level} de ${DETALLE_LEVELS}: vale ${detallePoints(level)}`}>
      {Array.from({ length: DETALLE_LEVELS }, (_, index) => {
        const step = index + 1;
        const state = step < level ? "dn" : step === level ? "on" : "off";
        return (
          <span
            key={step}
            className={cn("flex flex-col items-center gap-[5px] text-[11px] tabular-nums", state === "on" ? "font-semibold text-star" : "text-faint")}
            data-paso={state}
          >
            <span className={cn("h-1.5 w-full rounded-full", state === "on" ? "bg-star" : state === "dn" ? "bg-danger/35" : "bg-chrome")} />
            {detallePoints(step)}
          </span>
        );
      })}
    </div>
  </div>
);

/** Four frame corners over the crop. */
const Corners = () => (
  <>
    {(["left-3.5 top-3.5 border-l-[3px] border-t-[3px] rounded-tl-lg", "right-3.5 top-3.5 border-r-[3px] border-t-[3px] rounded-tr-lg", "bottom-3.5 left-3.5 border-b-[3px] border-l-[3px] rounded-bl-lg", "bottom-3.5 right-3.5 border-b-[3px] border-r-[3px] rounded-br-lg"] as const).map((place) => (
      <span key={place} aria-hidden="true" className={cn("pointer-events-none absolute size-[1.625rem] border-paper/85", place)} />
    ))}
  </>
);

/** A poster that just ended: what it was and what it gave. */
const Reveal = ({ poster }: { poster: DetallePosterView }) => (
  <div className="flex flex-col items-center gap-3 text-center" data-detalle="revelado">
    <span className="block w-[10.5rem] overflow-hidden rounded-2xl shadow-[0_26px_50px_-22px_rgba(0,0,0,.95),0_0_0_1px_rgba(255,255,255,.08)]">
      <PosterImage name={poster.reveal?.name ?? ""} posterPath={poster.reveal?.posterPath ?? null} sizes="168px" tmdbSize="w342" priority />
    </span>
    <p className={cn("text-sm font-semibold", poster.status === "solved" ? "text-success" : "text-danger")}>
      {poster.status === "solved" ? `¡Era! +${poster.points} ${poster.points === 1 ? "punto" : "puntos"}` : "Esta no salió"}
    </p>
    <p className="font-serif text-[1.35rem] font-semibold leading-tight text-paper">
      {poster.reveal?.name ?? "Película"}
      {poster.reveal?.year ? <span className="ml-2 text-base font-normal text-fog">{poster.reveal.year}</span> : null}
    </p>
  </div>
);

/**
 * Detalle's play screen (board J-1-detalle): the crop the server cut for the current poster and
 * level, as wide as the screen with frame corners; the six-step scale; the wrong guesses as chips;
 * the title search. While the search has focus (keyboard up) the crop shrinks so the field and the
 * first suggestion stay in view. The poster arrives only after it is solved or failed. When the
 * third poster ends, «Ver resultado» refreshes the page into the day table.
 */
export const DetalleGame = ({ initialView }: { initialView: DetalleView }) => {
  const router = useRouter();
  const [view, setView] = useState(initialView);
  /** The poster that just ended, shown until «Siguiente». */
  const [ended, setEnded] = useState<DetallePosterView | null>(null);
  const [pending, setPending] = useState(false);

  const current = view.current == null ? null : view.posters[view.current]!;

  const send = (guess: TitleGuess | null) => {
    if (pending || !current) return;
    setPending(true);
    const before = current.index;
    answerDetalleStep(view.partidaId, view.step, guess)
      .then((outcome) => {
        if (!outcome.ok) {
          if (outcome.view) setView(outcome.view);
          showActionError({ title: outcome.error });
          return;
        }
        const after = outcome.view.posters[before]!;
        if (after.status === "solved" || after.status === "failed") setEnded(after);
        setView(outcome.view);
      })
      .catch(() => showActionError({ title: "No se pudo enviar", description: "Revisa tu conexión e intenta otra vez." }))
      .finally(() => setPending(false));
  };

  const eyebrow = `n.º ${view.number} · póster ${Math.min((view.current ?? DETALLE_POSTERS - 1) + 1, DETALLE_POSTERS)} de ${DETALLE_POSTERS}`;
  /** «No sé» taps on the current poster: misses without a name. */
  const unknowns = current ? Math.max(0, current.level - 1 - current.misses.length) : 0;

  return (
    <div className="group/detalle flex flex-1 flex-col gap-3" data-detalle="juego">
      <MayorTopBar eyebrow={eyebrow} title="Detalle" backHref={JUEGOS_PATH} chip={<LensChip>Llevas {view.score}</LensChip>} />

      {ended ? (
        <>
          <Reveal poster={ended} />
          <div className="flex-1" />
          {view.finished ? (
            <button type="button" onClick={() => router.refresh()} className={buttonClass({ variant: "primary", size: "lg", className: "w-full" })}>
              Ver resultado
            </button>
          ) : (
            <button type="button" onClick={() => setEnded(null)} className={buttonClass({ variant: "primary", size: "lg", className: "w-full" })} autoFocus>
              Siguiente póster
            </button>
          )}
        </>
      ) : current ? (
        <>
          <div
            className="relative aspect-square w-full overflow-hidden rounded-[1.625rem] border border-white/[0.09] bg-[#07090b] transition-[aspect-ratio,height] duration-200 group-has-[input[type=search]:focus]/detalle:aspect-auto group-has-[input[type=search]:focus]/detalle:h-40 motion-reduce:transition-none"
            data-detalle="marco"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a server-cut crop, private and never optimized. */}
            <img
              key={`${current.index}-${current.level}`}
              src={`/extras/detalle/recorte/${view.partidaId}?p=${current.index}&n=${current.level}`}
              alt={`Recorte ${current.level} de ${DETALLE_LEVELS} de un póster`}
              width={500}
              height={500}
              className="absolute inset-0 size-full object-cover"
              data-detalle="recorte"
            />
            <Corners />
            <span className="absolute bottom-3.5 left-1/2 -translate-x-1/2 rounded-full border border-line bg-canvas/80 px-2.5 py-1 text-xs font-semibold text-paper">
              Recorte {current.level} de {DETALLE_LEVELS}
            </span>
          </div>
          <Steps level={current.level} />
          {current.misses.length > 0 || unknowns > 0 ? (
            <div className="flex flex-wrap items-center gap-2" data-detalle="fallos">
              {current.misses.length > 0 ? (
                <ul className="contents" aria-label="Lo que no era">
                  {current.misses.map((name, index) => (
                    <li
                      key={`${name}-${index}`}
                      className="inline-flex h-[1.875rem] max-w-full items-center gap-1.5 rounded-full border border-danger/40 bg-danger/10 px-2.5 text-[13px] text-danger"
                    >
                      <XIcon />
                      <s className="truncate decoration-[1.5px]">{name}</s>
                    </li>
                  ))}
                </ul>
              ) : null}
              {unknowns > 0 ? (
                <span className="text-xs text-fog">
                  {current.misses.length > 0 ? "y " : ""}
                  {unknowns === 1 ? "un «no sé»" : `${unknowns} «no sé»`}
                </span>
              ) : null}
            </div>
          ) : null}
          <DiariaTitleSearch placeholder="¿Qué película es?" disabled={pending} onPick={send} />
          <div className="flex-1" />
          <button
            type="button"
            disabled={pending}
            onClick={() => send(null)}
            className={buttonClass({ variant: "secondary", size: "lg", className: "w-full gap-1.5" })}
            data-detalle="no-se"
          >
            {current.level >= DETALLE_LEVELS ? (
              "No sé, ver cuál era"
            ) : (
              <>
                No sé, ábrelo más<span className="font-normal text-fog">· valdrá {detallePoints(current.level + 1)}</span>
              </>
            )}
          </button>
        </>
      ) : (
        <button type="button" onClick={() => router.refresh()} className={buttonClass({ variant: "primary", size: "lg", className: "w-full" })}>
          Ver resultado
        </button>
      )}
    </div>
  );
};
