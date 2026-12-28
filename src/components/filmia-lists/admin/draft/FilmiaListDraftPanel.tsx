"use client";

import { useState, useTransition } from "react";
import { requestFilmiaListDraftAction } from "@/app/actions/filmia-lists-draft";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { DRAFT_TEXT_MAX, DRAFT_TEXT_MIN, type DraftTitle } from "@/lib/filmia-lists/draft";
import { buttonClass, fieldClass } from "@/lib/ui";

/**
 * FIL-I82-5 · «Pedir borrador» in the /admin list editor. With the AI switch on: paste the source,
 * ask Claude, and its titles land in the list (doubtful ones «por confirmar»). With it off there
 * is no button: the list is made by hand. Either way it says how many titles still need a look.
 */
export const FilmiaListDraftPanel = ({
  aiOn,
  pendingCount,
  onDraft,
}: {
  aiOn: boolean;
  pendingCount: number;
  onDraft: (titles: DraftTitle[]) => void;
}) => {
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [notFound, setNotFound] = useState<string[]>([]);
  const [asking, startAsking] = useTransition();

  const ask = () =>
    startAsking(async () => {
      setMessage(null);
      setNotFound([]);
      const outcome = await answerOr(() => requestFilmiaListDraftAction(text), (message) => ({ ok: false as const, reason: "failed" as const, message }));
      if (!outcome.ok) {
        setMessage({ tone: "error", text: outcome.message });
        return;
      }
      onDraft(outcome.titles);
      setNotFound(outcome.notFound);
      const doubtful = outcome.titles.filter((title) => title.pending).length;
      setMessage({
        tone: "ok",
        text:
          outcome.titles.length === 0
            ? "Claude no encontró títulos en ese texto."
            : `Claude trajo ${outcome.titles.length} ${outcome.titles.length === 1 ? "título" : "títulos"}${doubtful ? `; ${doubtful} por confirmar` : ""}. Revísalos y guarda el borrador.`,
      });
    });

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl border border-dashed border-line p-3"
      aria-label="Borrador de Claude"
      data-part="filmia-list-draft"
    >
      {aiOn ? (
        <>
          <label className="flex flex-col gap-1 text-sm text-fog">
            Texto de la fuente
            <textarea
              className={cn(fieldClass, "min-h-28")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={DRAFT_TEXT_MAX}
              placeholder="Pega aquí el artículo, la entrevista o la lista tal cual."
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={ask}
              disabled={asking || text.trim().length < DRAFT_TEXT_MIN}
              className={buttonClass({ variant: "secondary", size: "sm" })}
              data-filmia-list-draft-button
            >
              {asking ? "Claude está leyendo…" : "Pedir borrador"}
            </button>
            <span className="text-xs text-fog">Claude propone; tú confirmas antes de publicar.</span>
          </div>
        </>
      ) : (
        <p className="text-sm text-fog">La IA está apagada en Admin: arma la lista a mano con el buscador.</p>
      )}
      {message ? (
        <p role="status" className={cn("text-sm", message.tone === "error" ? "text-danger" : "text-paper")}>
          {message.text}
        </p>
      ) : null}
      {notFound.length > 0 ? (
        <p className="text-xs text-fog">No los encontré, agrégalos a mano: {notFound.join(", ")}.</p>
      ) : null}
      {pendingCount > 0 ? (
        <p className="text-sm text-star" data-filmia-list-pending-count>
          {pendingCount === 1 ? "1 título por confirmar" : `${pendingCount} títulos por confirmar`}: confírmalos o quítalos
          antes de publicar.
        </p>
      ) : null}
    </section>
  );
};
