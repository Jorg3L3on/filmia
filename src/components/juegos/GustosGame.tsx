"use client";

import Link from "next/link";
import { useState } from "react";
import { answerGustosPair } from "@/app/actions/retos";
import { Encabezado } from "@/components/juegos/piezas/Encabezado";
import { Tira } from "@/components/juegos/piezas/Piezas";
import { AbreResultado } from "@/components/juegos/VerResultado";
import { Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { critterDe } from "@/components/juegos/monstruitos/quien";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { DUELOS_PATH } from "@/lib/juegos/retos/core";
import type { GustosCard, GustosView } from "@/lib/juegos/retos/gustos";
import { dismissErrorToasts } from "@/lib/toast";
import { showActionError } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";
import "@/components/juegos/portada/extras.css";

type Reveal = { pick: string; correct: boolean; ra: number; rb: number; pair: { a: GustosCard; b: GustosCard } };

/**
 * Duelo de gustos (FIL-I53-6, board D-3-gustos): two films the other person rated; which one did
 * they like more? No rating shows before the answer; after it, both of theirs.
 */
export const GustosGame = ({ initialView, rival }: { initialView: GustosView; rival: { name: string; initial: string } }) => {
  const [view, setView] = useState(initialView);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  /** The film just tapped, marked at once while the answer travels. */
  const [saving, setSaving] = useState<string | null>(null);

  const pair = reveal?.pair ?? view.pair;

  const pick = async (catalogId: string) => {
    if (!view.pair || saving || reveal) return;
    setSaving(catalogId);
    try {
      const outcome = await answerGustosPair(view.partidaId, view.index, catalogId);
      if (!outcome.ok) {
        if (outcome.view) setView(outcome.view);
        showActionError({ title: "No se pudo contestar", description: outcome.error });
        return;
      }
      dismissErrorToasts();
      setReveal({ pick: catalogId, correct: outcome.correct, ra: outcome.ra, rb: outcome.rb, pair: view.pair });
      setView(outcome.view);
    } catch {
      showActionError({ title: "Sin conexión", description: "Tu duelo sigue guardado. Vuelve a intentarlo." });
    } finally {
      setSaving(null);
    }
  };

  const card = (film: GustosCard, rating: number | null, liked: boolean | null) => {
    const mine = (reveal?.pick ?? saving) === film.catalogId;
    const tone = !mine || !reveal ? undefined : reveal.correct ? "bien" : "mal";
    return (
      <button
        key={film.catalogId}
        type="button"
        onClick={() => pick(film.catalogId)}
        disabled={saving != null || reveal != null || view.cancelled}
        className={cn("ex-toca", focusRing)}
        aria-pressed={mine}
        data-gustos-carta={film.catalogId}
        data-tuya={mine ? (tone ?? "") : undefined}
        data-gusta={liked ? "" : undefined}
        data-no={liked === false || (saving != null && !mine) ? "" : undefined}
      >
        <span className="ex-gustos-poster">
          <PosterImage name={film.name} posterPath={film.posterPath} sizes="170px" tmdbSize="w342" ratio="fill" priority />
          {mine ? (
            <em className="ex-gustos-tuya not-italic" data-tono={tone}>
              Tu respuesta
            </em>
          ) : null}
        </span>
        <b>{film.name}</b>
        {rating != null ? (
          <>
            <span className="ex-sf ex-num ex-gustos-nota">{rating}</span>
            <span className="ex-nota">la nota de {rival.name}</span>
          </>
        ) : null}
      </button>
    );
  };

  return (
    <div
      className="ex ex-pagina jg flex-1"
      data-tinte="duelos"
      data-gustos={view.cancelled ? "cancelado" : view.finished ? "fin" : reveal ? "contestado" : saving ? "guardando" : "par"}
    >
      <div className="ex-ambiente" aria-hidden="true" />
      <Encabezado
        titulo="Duelo de gustos"
        detalle={`${Math.min(view.index + (reveal ? 0 : 1), view.total)} de ${view.total}`}
        volver={DUELOS_PATH}
        volverLabel="Salir del duelo"
        derecha={
          <>
            <Elenco critters={[critterDe(rival.name)]} />
            <Monstruito critter={critterDe(rival.name)} seat={1} size={44} />
          </>
        }
      />
      {view.cancelled ? (
        <>
          <p className="ex-panel is-texto">Este duelo se canceló: alguien dejó de compartir sus notas en juegos. No cuenta para nadie.</p>
          <Link href={DUELOS_PATH} className={cn("ex-cristal ex-boton is-libre w-full", focusRing)}>
            Volver a Duelos
          </Link>
        </>
      ) : pair ? (
        <>
          <p className="ex-sf ex-gustos-pregunta">
            ¿Cuál le gustó más a <em>{rival.name}</em>?
          </p>
          <div className="ex-gustos">
            {card(pair.a, reveal ? reveal.ra : null, reveal ? reveal.ra > reveal.rb : null)}
            {card(pair.b, reveal ? reveal.rb : null, reveal ? reveal.rb > reveal.ra : null)}
          </div>
        </>
      ) : null}
      {reveal ? (
        <p className="ex-dicho text-center" data-tono={reveal.correct ? undefined : "mal"} role="status">
          {reveal.correct ? "Acertaste." : `No: ${rival.name} prefirió la otra.`}
        </p>
      ) : null}
      {reveal && !view.finished ? (
        // Above the count, so it is on screen without scrolling on a small phone.
        <button type="button" onClick={() => setReveal(null)} className={cn("ex-cristal ex-boton is-libre w-full", focusRing)} data-gustos="siguiente">
          Siguiente par
        </button>
      ) : null}
      {view.cancelled ? null : (
        <div className="ex-panel is-texto mt-auto flex flex-col gap-3">
          <span className="flex flex-wrap justify-between gap-x-3">
            <span>Tú adivinando a {rival.name}</span>
            <b className="ex-num font-semibold text-white">Llevas {view.score}</b>
          </span>
          <Tira results={view.answered.map((item) => item.correct)} total={view.total} label={`${view.score} aciertos en ${view.answered.length} de ${view.total}`} />
        </div>
      )}
      {view.finished ? (
        <div className="ex-nota flex justify-center text-center">
          <AbreResultado ms={reveal ? 1800 : 0}>Contando tus aciertos…</AbreResultado>
        </div>
      ) : null}
    </div>
  );
};
