"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { SendIcon } from "@/components/para-ti/icons";
import { Sheet, SheetHandle, useOpenGeneration } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import { PIDE_TEXT_MAX } from "@/lib/pide/request";
import { buttonClass, focusRing } from "@/lib/ui";

/**
 * Para ti's one place to ask (FIL-128): a glass field under the deck that opens a sheet. In a
 * conversation the sheet offers both things the person may mean: «Afinar» keeps the conversation
 * and adds to it, «Pedido nuevo» starts another and leaves this one where it is.
 */

const EXAMPLES = [
  "Algo que me tenga al borde del asiento",
  "Para reír sin pensar",
  "Una joya que casi nadie conoce",
  "Corta, menos de hora y media",
  "Para llorar un poco",
  "Algo para ver en pareja",
];

const REFINES = ["Más ligera", "Más reciente", "Menos conocida", "Más corta", "De otro país"];

export type ComposerMode = "afinar" | "nuevo";

type Props = {
  open: boolean;
  onOpen: (mode?: ComposerMode) => void;
  onClose: () => void;
  /** The conversation that can be refined: its short name. Null on «Hoy». */
  refining: string | null;
  mode: ComposerMode;
  onMode: (mode: ComposerMode) => void;
  onAsk: (text: string, mode: ComposerMode) => void;
  /** Claude is still answering, or is paused: the field says so and does not open. */
  blocked: string | null;
  /** «Mis plataformas», «Películas» and «Series», the same switches as on the page. */
  switches: ReactNode;
};

export const ParaTiComposer = ({ open, onOpen, onClose, refining, mode, onMode, onAsk, blocked, switches }: Props) => {
  const titleId = useId();
  const generation = useOpenGeneration(open);
  const afinar = mode === "afinar" && refining != null;
  return (
    <>
      <button
        type="button"
        className={cn("cine-vidrio pt-componer", focusRing)}
        onClick={() => onOpen()}
        disabled={blocked != null}
        aria-haspopup="dialog"
        data-para-ti="componer"
      >
        <span className="pt-componer-text">{blocked ?? (refining ? "Afina este pedido o pide otra cosa…" : "Pide algo: suspenso, una comedia rara…")}</span>
        <span className="pt-componer-send" aria-hidden="true">
          <SendIcon />
        </span>
      </button>
      <Sheet open={open} onClose={onClose} labelledBy={titleId} panelClassName="pt-sheet">
        <Form key={generation} titleId={titleId} afinar={afinar} refining={refining} onMode={onMode} onAsk={onAsk} switches={switches} />
      </Sheet>
    </>
  );
};

const Form = ({
  titleId,
  afinar,
  refining,
  onMode,
  onAsk,
  switches,
}: Pick<Props, "refining" | "onMode" | "onAsk" | "switches"> & { titleId: string; afinar: boolean }) => {
  const [text, setText] = useState("");
  const mode: ComposerMode = afinar ? "afinar" : "nuevo";
  const words = text.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (afinar && !words) return;
    onAsk(words, mode);
  };
  return (
    <form onSubmit={submit} className="pt-sheet-body" data-para-ti="pedir">
      <SheetHandle className="mx-auto" />
      <h2 id={titleId} className="pt-sheet-title">
        {afinar ? "Afina tu pedido" : "¿Qué se te antoja?"}
      </h2>
      {refining ? (
        <div className="pt-segmento" role="group" aria-label="Qué hacer con lo que escribas">
          <button type="button" className={cn("pt-segmento-item", afinar && "vidrio vidrio-elegido", focusRing)} aria-pressed={afinar} onClick={() => onMode("afinar")}>
            <span className="pt-segmento-text">Afinar «{refining}»</span>
          </button>
          <button type="button" className={cn("pt-segmento-item", !afinar && "vidrio vidrio-elegido", focusRing)} aria-pressed={!afinar} onClick={() => onMode("nuevo")}>
            <span className="pt-segmento-text">Pedido nuevo</span>
          </button>
        </div>
      ) : null}
      <label className="sr-only" htmlFor={`${titleId}-campo`}>
        {afinar ? "Cómo lo afinamos" : "Qué quieres ver"}
      </label>
      <input
        id={`${titleId}-campo`}
        className="vidrio-campo pt-campo"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={PIDE_TEXT_MAX}
        placeholder={afinar ? "Más oscura, sin subtítulos, de los noventa…" : "Un antojo, o describe la que no recuerdas…"}
        autoComplete="off"
        enterKeyHint="send"
        data-no-sheet-drag
        autoFocus
      />
      <div className="pt-sheet-block" data-no-sheet-drag>
        <p className="pt-sheet-label">{afinar ? "Atajos" : "Ideas"}</p>
        <div className="pt-atajos">
          {(afinar ? REFINES : EXAMPLES).map((item) => (
            <button key={item} type="button" className={cn("vidrio pt-atajo", focusRing)} onClick={() => onAsk(item, mode)}>
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="pt-sheet-block">
        <p className="pt-sheet-label">Qué buscar</p>
        <div className="pt-filtros is-sheet">{switches}</div>
      </div>
      <button type="submit" className={buttonClass({ size: "lg", className: "w-full press-scale" })} disabled={afinar && !words} data-para-ti="enviar">
        {afinar ? "Afinar" : words ? "Pedir" : "Sorpréndeme"}
      </button>
      <p className="pt-sheet-note">{afinar ? "Lo que ya te propuso se queda en el hilo." : "Queda en «Tus pedidos», solo para ti, y lo puedes borrar."}</p>
    </form>
  );
};
