"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { answerRepartoTry } from "@/app/actions/diarias";
import { DiariaTitleSearch } from "@/components/juegos/DiariaTitleSearch";
import { Encabezado, Juego, Lavado } from "@/components/juegos/piezas/Encabezado";
import { Escalera, Fallos } from "@/components/juegos/piezas/Piezas";
import { useSuena } from "@/components/juegos/piezas/Sonido";
import { PosterImage } from "@/components/PosterImage";
import type { TitleGuess } from "@/lib/juegos/diarias/core";
import { REPARTO_CAST, REPARTO_TRIES, repartoAttempt, repartoPoints } from "@/lib/juegos/diarias/reparto";
import type { RepartoView } from "@/lib/juegos/diarias/reparto-store";
import { tmdbPosterUrl, tmdbProfileUrl } from "@/lib/tmdb-images";
import { showActionError } from "@/lib/toast-alerts";

/** The cast in a 3 × 2 grid, the least known first; the covered ones are dashed slots. */
export const RepartoCast = ({ view, fresh = false }: { view: RepartoView; fresh?: boolean }) => {
  const slots = Math.max(REPARTO_CAST, view.cast.length + view.hidden);
  return (
    <ol className="jg-caras" aria-label="Reparto" data-reparto="reparto">
      {view.cast.map((person, index) => {
        const newest = fresh && index === view.cast.length - 1 && !view.finished && index > 0;
        return (
          <li key={person.id} className={newest ? "jg-voltea" : undefined} data-reparto="persona" data-nueva={newest ? "true" : undefined}>
            <span className="jg-cara-foto">
              <PosterImage name={person.name} posterPath={tmdbProfileUrl(person.profilePath, "h632")} ratio="fill" sizes="(orientation: landscape) 16vw, 30vw" />
            </span>
            <b>{person.name}</b>
            {person.character ? <span>{person.character}</span> : null}
          </li>
        );
      })}
      {Array.from({ length: slots - view.cast.length }, (_, index) => {
        const position = view.cast.length + index + 1;
        return (
          <li key={`tapado-${position}`} data-reparto="tapado">
            <span className="jg-cara-foto jg-cara-tapada jg-sf" aria-hidden="true">
              ?
            </span>
            <span className="sr-only">{position === slots ? "Tapado: quien protagoniza, al final" : "Tapado"}</span>
          </li>
        );
      })}
    </ol>
  );
};

/**
 * Reparto misterioso (FIL-I54-3, drawn in FIL-I96 on the board «Reparto»): the faces, what a hit is
 * worth now, the wrong guesses and the title search. The light behind comes from the newest face,
 * never from the film. When it ends, «Ver resultado» refreshes the page into the answer and the day table.
 */
export const RepartoGame = ({ initialView }: { initialView: RepartoView }) => {
  const router = useRouter();
  const son = useSuena();
  const [view, setView] = useState(initialView);
  const [pending, setPending] = useState(false);
  const [fresh, setFresh] = useState(false);

  const send = (guess: TitleGuess | null) => {
    if (pending || view.finished) return;
    setPending(true);
    son("toque");
    answerRepartoTry(view.partidaId, view.step, guess)
      .then((outcome) => {
        if (!outcome.ok) {
          if (outcome.view) setView(outcome.view);
          showActionError({ title: outcome.error });
          return;
        }
        if (outcome.correct) son("acierto", { paso: Math.min(outcome.view.score, 6), k: 0 });
        else if (guess || outcome.view.finished) son("fallo", { k: 0 });
        else son("sigo", { racha: outcome.view.tries });
        setFresh(!outcome.correct);
        setView(outcome.view);
      })
      .catch(() => showActionError({ title: "No se pudo enviar", description: "Revisa tu conexión e intenta otra vez." }))
      .finally(() => setPending(false));
  };

  const lastTry = view.tries + 1 >= view.maxTries;
  const vale = repartoPoints(repartoAttempt(view));

  return (
    <Juego className="jg-reparto" data-reparto="juego" data-estado={view.finished ? (view.solved ? "acierto" : "fallo") : undefined}>
      <Lavado src={view.finished ? tmdbPosterUrl(view.answer?.posterPath, "w185") : tmdbProfileUrl(view.cast.at(-1)?.profilePath)} />
      <Encabezado titulo="Reparto misterioso" detalle={`n.º ${view.number}`} sonido />
      <main className="jg-reparto-juego">
        {view.finished ? (
          <div className="jg-reparto-era" role="status">
            <p>{view.solved ? `¡Era! +${view.score}` : "Esta no salió. Era"}</p>
            <h2 className="jg-sf" data-largo={(view.answer?.name.length ?? 0) > 22 ? "true" : undefined}>
              {view.answer?.name ?? "Película"}
            </h2>
          </div>
        ) : (
          <h2 className="jg-sf jg-reparto-pregunta">¿En qué película salen?</h2>
        )}
        <RepartoCast view={view} fresh={fresh} />
        <section className="jg-reparto-pie">
          {view.finished ? (
            <button type="button" onClick={() => router.refresh()} className="jg-cristal jg-press" autoFocus>
              Ver resultado
            </button>
          ) : (
            <>
              <Fallos names={view.misses} />
              <Escalera total={REPARTO_TRIES} vale={vale} />
              <DiariaTitleSearch key={view.step} placeholder="Escribe el título" disabled={pending} onPick={send} />
              <button type="button" disabled={pending} onClick={() => send(null)} className="jg-vidrio jg-press" data-reparto="pista">
                {lastTry ? "No sé, ver cuál era" : `Otra pista, valdrá ${repartoPoints(view.tries + 2)}`}
              </button>
            </>
          )}
        </section>
      </main>
    </Juego>
  );
};
