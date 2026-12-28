"use client";

import { useState } from "react";
import { savePronosticoAction } from "@/app/actions/estrenos";
import { PosterImage } from "@/components/PosterImage";
import { AvatarDe, ElencoDe } from "@/components/juegos/monstruitos/Avatar";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { DEFAULT_GUESS, MAX_GUESS, MIN_GUESS, tenths, votesLine } from "@/lib/juegos/estrenos/core";
import type { EstrenoCard, EstrenoForecast } from "@/lib/juegos/estrenos/store";
import { focusRing } from "@/lib/ui";

/** Quiniela de estrenos (FIL-I55-1, board G-2-estrenos): one card per release. */

const Forecasts = ({ items, highlight }: { items: EstrenoForecast[]; highlight: boolean }) => (
  <ul className="ex-estreno-gente" aria-label="Pronósticos de los demás">
    {items.map((item) => (
      <li key={item.userId}>
        <AvatarDe nombre={item.name} />
        <span>{item.name}</span>
        <b className="ex-num" data-tono={highlight && item.winner ? "bien" : undefined}>
          {tenths(item.guess)}
        </b>
      </li>
    ))}
  </ul>
);

const Stepper = ({ value, onChange, disabled }: { value: number; onChange: (value: number) => void; disabled: boolean }) => (
  <div className="ex-pasador">
    <button type="button" className={cn("ex-vidrio", focusRing)} aria-label="Bajar una décima" disabled={disabled || value <= MIN_GUESS} onClick={() => onChange(value - 1)}>
      −
    </button>
    <output className="ex-sf ex-num" aria-live="polite">
      {tenths(value)}
    </output>
    <button type="button" className={cn("ex-vidrio", focusRing)} aria-label="Subir una décima" disabled={disabled || value >= MAX_GUESS} onClick={() => onChange(value + 1)}>
      +
    </button>
  </div>
);

const Card = ({ initial }: { initial: EstrenoCard }) => {
  const [card, setCard] = useState(initial);
  const [value, setValue] = useState(initial.mine ?? DEFAULT_GUESS);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = card.phase === "abierta";
  const dirty = card.mine == null || card.mine !== value;

  const save = async () => {
    setPending(true);
    setError(null);
    const outcome = await answerOr<Awaited<ReturnType<typeof savePronosticoAction>>>(
      () => savePronosticoAction(card.catalogId, value),
      (message) => ({ ok: false, error: message }),
    );
    setPending(false);
    if (outcome.ok) setCard(outcome.card);
    else setError(outcome.error);
  };

  const others = card.others;

  return (
    <li className="ex-panel" data-estreno={card.catalogId} data-phase={card.phase}>
      <div className="ex-estreno-cabeza">
        <span className="ex-poster">
          <PosterImage name={card.name} posterPath={card.posterPath} sizes="60px" tmdbSize="w185" ratio="fill" />
        </span>
        <div className="min-w-0 flex-1">
          <b>{card.name}</b>
          <span className="ex-estado is-libre">{card.chip}</span>
          {card.phase === "resuelta" && card.actual != null ? (
            <p>
              Quedó en <b>{tenths(card.actual)}</b>.{" "}
              {card.mine == null
                ? `No votaste. Más cerca: ${card.winners.join(", ") || "nadie"}.`
                : card.iWon
                  ? `Tú dijiste ${tenths(card.mine)}: ${
                      card.winners.length > 1 ? `empate con ${card.winners.filter((name) => name !== "Tú").join(", ")}, lo más cerca` : "lo más cerca de todos"
                    }.`
                  : `Tú dijiste ${tenths(card.mine)}. Más cerca: ${card.winners.join(", ")}.`}
            </p>
          ) : !open ? (
            <p>
              {card.mine == null ? "No votaste en esta." : `Tu pronóstico: ${tenths(card.mine)}.`}{" "}
              {card.phase === "pendiente" ? "IMDb aún no tiene su nota; se revisa cada día." : null}
            </p>
          ) : null}
        </div>
      </div>

      {open ? (
        <div className="ex-estreno-voto">
          <Stepper
            value={value}
            onChange={(next) => {
              setValue(next);
              setError(null);
            }}
            disabled={pending}
          />
          {dirty || pending ? (
            <button type="button" onClick={save} disabled={pending} className={cn("ex-cristal ex-boton is-chico", focusRing)} data-estrenos="guardar">
              {pending ? "Guardando…" : card.mine == null ? "Guardar" : "Cambiar"}
            </button>
          ) : (
            <span className="ex-estado" role="status" data-estrenos="guardado">
              Guardado
            </span>
          )}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="ex-aviso mt-3">
          {error}
        </p>
      ) : null}

      {card.revealed ? (
        others.length > 0 ? <Forecasts items={others} highlight={card.phase === "resuelta"} /> : null
      ) : (
        <p className="ex-nota" data-estrenos="ocultos">
          {votesLine(card.votes, card.mine != null)}
        </p>
      )}
    </li>
  );
};

export const EstrenosGame = ({ cards }: { cards: EstrenoCard[] }) => (
  <>
    <ElencoDe nombres={cards.flatMap((card) => card.others.map((other) => other.name))} />
    <ul className="ex-estrenos">
      {cards.map((card) => (
        <Card key={card.catalogId} initial={card} />
      ))}
    </ul>
  </>
);
