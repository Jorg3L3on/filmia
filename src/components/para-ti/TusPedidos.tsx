"use client";

import { useState } from "react";
import { removeAllPedidos, removePedido } from "@/app/actions/para-ti";
import { BackDisc } from "@/components/BackDisc";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Luz } from "@/components/para-ti/filas/Luz";
import { Papelera } from "@/components/para-ti/filas/piezas";
import { CloseIcon } from "@/components/para-ti/icons";
import { PedidoFila } from "@/components/para-ti/PedidoFila";
import { cn } from "@/lib/cn";
import type { Antojo } from "@/lib/pide/antojos";
import { PEDIDOS_KEEP, pedidoTrail } from "@/lib/pide/pedidos";
import { focusRing } from "@/lib/ui";

/** «Tus pedidos» (FIL-128): everything the person asked, with its covers. Each can be erased, and all at once. */
export const TusPedidos = ({ pedidos: stored }: { pedidos: Antojo[] }) => {
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState<Antojo | "all" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const pedidos = stored.filter((pedido) => !gone.has(pedido.id));

  const erase = async () => {
    if (confirming == null) return;
    setDeleting(true);
    setFailed(null);
    const result = await (confirming === "all" ? removeAllPedidos() : removePedido(confirming.id)).catch(() => null);
    setDeleting(false);
    if (!result?.ok) return setFailed("No se pudo borrar. Intenta otra vez.");
    setGone((before) => new Set([...before, ...(confirming === "all" ? stored.map((pedido) => pedido.id) : [confirming.id])]));
    setConfirming(null);
  };

  return (
    <div className="fl" data-para-ti="pedidos">
      <Luz color={null} />
      <div className="fl-arriba">
        <BackDisc href="/para-ti/antojo" label="Volver a Se me antoja" />
        {pedidos.length > 0 ? (
          <button type="button" className={cn("cine-disco press-scale", focusRing)} aria-label="Borrar todo" onClick={() => setConfirming("all")} data-para-ti="borrar-todo">
            <Papelera />
          </button>
        ) : null}
      </div>
      <h1 className="fl-h1 fl-lado mt-4">Tus pedidos</h1>
      {pedidos.length === 0 ? <p className="fl-vacio">Aquí queda lo que le pidas a Claude, para volver cuando quieras.</p> : null}
      {pedidos.map((pedido) => (
        <PedidoFila
          key={pedido.id}
          pedido={pedido}
          chica
          action={
            <button type="button" className={cn("fl-puntos", focusRing)} aria-label={`Borrar «${pedidoTrail(pedido.steps)}»`} onClick={() => setConfirming(pedido)}>
              <CloseIcon size={16} />
            </button>
          }
        />
      ))}
      {pedidos.length > 0 ? <p className="fl-pie fl-lado">Se guardan tus últimos {PEDIDOS_KEEP} pedidos, solo para ti.</p> : null}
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
        onConfirm={() => void erase()}
      />
    </div>
  );
};
