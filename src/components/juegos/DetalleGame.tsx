"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { answerDetalleStep } from "@/app/actions/diarias";
import { DiariaTitleSearch } from "@/components/juegos/DiariaTitleSearch";
import { Encabezado, Juego } from "@/components/juegos/piezas/Encabezado";
import { Escalera, Fallos } from "@/components/juegos/piezas/Piezas";
import { useSuena } from "@/components/juegos/piezas/Sonido";
import { PosterImage } from "@/components/PosterImage";
import type { TitleGuess } from "@/lib/juegos/diarias/core";
import { DETALLE_LEVELS, DETALLE_POSTERS, detallePoints } from "@/lib/juegos/diarias/detalle";
import type { DetallePosterView, DetalleView } from "@/lib/juegos/diarias/detalle-store";
import { showActionError } from "@/lib/toast-alerts";

/** The crop the server cut, whole at its width, over its own colors. The one before stays under it while the next one opens. */
const Recorte = ({ partidaId, poster }: { partidaId: string; poster: DetallePosterView }) => {
  const src = (level: number) => `/extras/detalle/recorte/${partidaId}?p=${poster.index}&n=${level}`;
  return (
    <div className="jg-recorte" data-detalle="marco">
      {/* eslint-disable @next/next/no-img-element -- server-cut crops, private and never optimized. */}
      <img key={`fondo-${poster.index}-${poster.level}`} src={src(poster.level)} alt="" aria-hidden="true" className="jg-recorte-fondo" />
      {poster.level > 1 ? <img key={`antes-${poster.index}-${poster.level}`} src={src(poster.level - 1)} alt="" aria-hidden="true" className="jg-recorte-imagen" /> : null}
      <img
        key={`${poster.index}-${poster.level}`}
        src={src(poster.level)}
        alt={`Recorte ${poster.level} de ${DETALLE_LEVELS} de un póster`}
        width={500}
        height={500}
        className="jg-recorte-imagen jg-abre"
        data-detalle="recorte"
      />
      {/* eslint-enable @next/next/no-img-element */}
    </div>
  );
};

/**
 * Detalle (FIL-I54-1, drawn in FIL-I96 on the board «Detalle»): the crop of the current poster edge to
 * edge, what a hit is worth now, the wrong guesses and the title search. While the search is open the
 * picture shrinks so the field and its first results stay over the keyboard. The poster arrives only
 * once solved or failed. After the third one «Ver resultado» refreshes the page into the day table.
 */
export const DetalleGame = ({ initialView }: { initialView: DetalleView }) => {
  const router = useRouter();
  const son = useSuena();
  const [view, setView] = useState(initialView);
  /** The poster that just ended, shown until «Siguiente póster». */
  const [ended, setEnded] = useState<DetallePosterView | null>(null);
  const [pending, setPending] = useState(false);

  const current = view.current == null ? null : view.posters[view.current]!;

  const send = (guess: TitleGuess | null) => {
    if (pending || !current) return;
    setPending(true);
    son("toque");
    const before = current.index;
    answerDetalleStep(view.partidaId, view.step, guess)
      .then((outcome) => {
        if (!outcome.ok) {
          if (outcome.view) setView(outcome.view);
          showActionError({ title: outcome.error });
          return;
        }
        const after = outcome.view.posters[before]!;
        if (after.status === "solved") son("acierto", { paso: Math.min(after.points, 6), k: 0 });
        else if (guess || after.status === "failed") son("fallo", { k: 0 });
        if (after.status === "solved" || after.status === "failed") setEnded(after);
        setView(outcome.view);
      })
      .catch(() => showActionError({ title: "No se pudo enviar", description: "Revisa tu conexión e intenta otra vez." }))
      .finally(() => setPending(false));
  };

  const poster = ended ?? current;
  /** «Ábrelo más» taps on the current poster: misses without a name. */
  const unknowns = current ? Math.max(0, current.level - 1 - current.misses.length) : 0;
  const solved = ended?.status === "solved";
  const vale = current ? detallePoints(current.level) : 1;

  return (
    <Juego className="jg-detalle" data-detalle="juego" data-estado={ended ? (solved ? "acierto" : "fallo") : undefined}>
      <div className="jg-detalle-foto">
        {ended ? (
          <div className="jg-detalle-poster" data-detalle="revelado">
            <div className="jg-lavado" aria-hidden="true">
              <PosterImage name="" posterPath={ended.reveal?.posterPath ?? null} ratio="fill" tmdbSize="w185" />
            </div>
            <div className="jg-detalle-cartel jg-estampa">
              <PosterImage name={ended.reveal?.name ?? ""} posterPath={ended.reveal?.posterPath ?? null} responsive sizes="(orientation: landscape) 40vw, 70vw" priority />
            </div>
          </div>
        ) : poster ? (
          <Recorte partidaId={view.partidaId} poster={poster} />
        ) : null}
        <i aria-hidden="true" />
      </div>
      <Encabezado
        titulo="Detalle"
        detalle={`n.º ${view.number}`}
        derecha={`Póster ${Math.min((poster?.index ?? DETALLE_POSTERS - 1) + 1, DETALLE_POSTERS)} de ${DETALLE_POSTERS}`}
        sonido
      />
      <main className="jg-detalle-juego">
        {ended ? (
          <>
            <p className="jg-detalle-veredicto" role="status">
              {solved ? `¡Era! +${ended.points}` : "Esta no salió"}
            </p>
            <h2 className="jg-sf" data-largo={(ended.reveal?.name.length ?? 0) > 22 ? "true" : undefined}>
              {ended.reveal?.name ?? "Película"}
            </h2>
            <p className="jg-detalle-llevas">
              {ended.reveal?.year ? `${ended.reveal.year} · ` : ""}Llevas {view.score} de {view.total}
            </p>
            <button type="button" onClick={() => (view.finished ? router.refresh() : setEnded(null))} className="jg-cristal jg-press" autoFocus>
              {view.finished ? "Ver resultado" : "Siguiente póster"}
            </button>
          </>
        ) : current ? (
          <>
            <h2 className="jg-sf">¿Qué película es?</h2>
            <Escalera total={DETALLE_LEVELS} vale={vale} />
            <div className="jg-detalle-fallos" data-detalle="fallos">
              <Fallos names={current.misses} extra={unknowns > 0 ? `${current.misses.length > 0 ? "y " : ""}${unknowns === 1 ? "un «no sé»" : `${unknowns} «no sé»`}` : null} />
            </div>
            <DiariaTitleSearch key={view.step} placeholder="Escribe el título" disabled={pending} onPick={send} />
            <button type="button" disabled={pending} onClick={() => send(null)} className="jg-vidrio jg-press" data-detalle="no-se">
              {current.level >= DETALLE_LEVELS ? "No sé, ver cuál era" : `Ábrelo más, valdrá ${detallePoints(current.level + 1)}`}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => router.refresh()} className="jg-cristal jg-press">
            Ver resultado
          </button>
        )}
      </main>
    </Juego>
  );
};
