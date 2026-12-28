"use client";

import { useId, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CloseIcon } from "@/components/para-ti/icons";
import { PosterImage } from "@/components/PosterImage";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import { mexicoDay } from "@/lib/pide/day";
import { PEDIDOS_KEEP, pedidoSection, pedidoTrail, type PedidoSection, type PedidoSummary } from "@/lib/pide/pedidos";
import { buttonClass, focusRing } from "@/lib/ui";

/**
 * «Tus pedidos» (FIL-128): what the person asked Para ti, newest first, so a conversation is not
 * lost when they ask for something else. A tap goes back to its deck; each one can be deleted,
 * and all of them at once.
 */

const SECTION_LABEL: Record<PedidoSection, string> = { hoy: "Hoy", semana: "Esta semana", antes: "Antes" };
const SECTIONS: PedidoSection[] = ["hoy", "semana", "antes"];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const metaOf = (pedido: PedidoSummary) =>
  [
    pedido.steps.length > 1 ? plural(pedido.steps.length, "paso", "pasos") : null,
    plural(pedido.count, "título", "títulos"),
    pedido.saved > 0 ? plural(pedido.saved, "guardada", "guardadas") : null,
  ]
    .filter(Boolean)
    .join(" · ");

type Props = {
  open: boolean;
  onClose: () => void;
  pedidos: PedidoSummary[];
  activeId: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => Promise<boolean>;
  onDeleteAll: () => Promise<boolean>;
};

export const ParaTiPedidos = ({ open, onClose, pedidos, activeId, onOpen, onDelete, onDeleteAll }: Props) => {
  const titleId = useId();
  /** What «Borrar» is about to delete: one conversation, or all of them. Nothing goes without a yes. */
  const [confirming, setConfirming] = useState<PedidoSummary | "all" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // The sheet is drawn in the browser only, so «today» is the person's now.
  const today = mexicoDay();
  const groups = SECTIONS.map((section) => ({ section, items: pedidos.filter((pedido) => pedidoSection(pedido.updatedAt, today, mexicoDay) === section) })).filter(
    (group) => group.items.length > 0,
  );
  return (
    <>
      <Sheet open={open} onClose={onClose} labelledBy={titleId} panelClassName="pt-sheet">
        <div className="pt-sheet-body">
          <SheetHandle className="mx-auto" />
          <div className="pt-pedidos-head">
            <h2 id={titleId} className="pt-sheet-title">
              Tus pedidos
            </h2>
            {pedidos.length > 0 ? (
              <button type="button" className={buttonClass({ variant: "danger", size: "sm" })} onClick={() => setConfirming("all")} data-para-ti="borrar-todo">
                Borrar todo
              </button>
            ) : null}
          </div>
          {pedidos.length === 0 ? (
            <p className="pt-pedidos-vacio">Aquí queda lo que le pidas a Claude, para volver cuando quieras.</p>
          ) : (
            <div className="pt-pedidos-lista" data-no-sheet-drag>
              {groups.map((group) => (
                <section key={group.section} aria-label={SECTION_LABEL[group.section]}>
                  <p className="pt-sheet-label">{SECTION_LABEL[group.section]}</p>
                  <ul className="pt-pedidos-items">
                    {group.items.map((pedido) => (
                      <li key={pedido.id} className={cn("pt-pedido", pedido.id === activeId && "is-on")} data-para-ti="pedido">
                        <button type="button" className={cn("pt-pedido-abrir", focusRing)} onClick={() => onOpen(pedido.id)} aria-current={pedido.id === activeId ? "true" : undefined}>
                          <span className="pt-pedido-fan" aria-hidden="true">
                            {[0, 1, 2].map((slot) => (
                              <span key={slot} className="pt-pedido-poster">
                                {pedido.posters[slot] !== undefined ? <PosterImage name="" posterPath={pedido.posters[slot]} ratio="fill" sizes="40px" tmdbSize="w185" /> : null}
                              </span>
                            ))}
                          </span>
                          <span className="pt-pedido-text">
                            <span className="pt-pedido-nombre">{pedidoTrail(pedido.steps)}</span>
                            <span className="pt-pedido-meta">{metaOf(pedido)}</span>
                          </span>
                        </button>
                        <button type="button" className={cn("pt-pedido-borrar", focusRing)} aria-label={`Borrar el pedido «${pedidoTrail(pedido.steps)}»`} onClick={() => setConfirming(pedido)}>
                          <CloseIcon size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          <p className="pt-sheet-note">Se guardan tus últimos {PEDIDOS_KEEP} pedidos, solo para ti.</p>
        </div>
      </Sheet>
      <ConfirmDialog
        open={confirming != null}
        onClose={() => {
          setConfirming(null);
          setFailed(null);
        }}
        title={confirming === "all" || confirming == null ? "¿Borrar todos tus pedidos?" : `¿Borrar «${pedidoTrail(confirming.steps)}»?`}
        description="Se va la conversación con sus cartas. Lo que guardaste en Quiero ver se queda."
        confirmLabel={confirming === "all" ? "Borrar todo" : "Borrar"}
        pending={deleting}
        pendingLabel="Borrando…"
        error={failed}
        glyph="trash"
        onConfirm={async () => {
          if (confirming == null) return;
          setDeleting(true);
          setFailed(null);
          const ok = confirming === "all" ? await onDeleteAll() : await onDelete(confirming.id);
          setDeleting(false);
          if (ok) setConfirming(null);
          else setFailed("No se pudo borrar. Intenta otra vez.");
        }}
      />
    </>
  );
};

