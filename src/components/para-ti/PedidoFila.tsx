"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { LogoPortada } from "@/components/para-ti/filas/piezas";
import { Riel } from "@/components/para-ti/filas/Fila";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { antojoHref } from "@/lib/filas/rutas";
import { cuando, type Antojo } from "@/lib/pide/antojos";
import { mexicoDay } from "@/lib/pide/day";
import { pedidoTrail } from "@/lib/pide/pedidos";
import { focusRing } from "@/lib/ui";

/** One past ask: its words, when, and its covers. A cover opens the deck on that card. */
export const PedidoFila = ({ pedido, onOpen, action, chica = false }: { pedido: Antojo; onOpen?: (card?: string) => void; action?: ReactNode; chica?: boolean }) => {
  const words = pedidoTrail(pedido.steps);
  // On the section itself the deck opens in place; a new tab still gets the link.
  const open = (card?: string) =>
    onOpen
      ? (event: MouseEvent) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onOpen(card);
        }
      : undefined;
  return (
    <section className={cn("fl-pedido", chica && "is-chica")} aria-label={words} data-para-ti="pedido">
      <div className="fl-pedido-cabeza">
        <Link href={antojoHref(pedido.id)} prefetch={false} onClick={open()} className={cn("fl-pedido-ir", focusRing)}>
          <span className="fl-pedido-texto">«{words}»</span>
          <span className="fl-pedido-fecha">{cuando(mexicoDay(new Date(pedido.updatedAt)), mexicoDay())}</span>
        </Link>
        {action}
      </div>
      <Riel>
        {pedido.covers.map((cover) => (
          <li key={cover.key}>
            <Link href={`${antojoHref(pedido.id)}&c=${cover.key}`} prefetch={false} onClick={open(cover.key)} className={cn("fl-portada press-scale", focusRing)} draggable={false}>
              <PosterImage name={cover.name} posterPath={cover.posterPath} ratio="fill" sizes={chica ? "80px" : "104px"} className="fl-portada-img" />
              <span className="sr-only">{cover.name}</span>
              <LogoPortada platform={cover.platform} />
            </Link>
          </li>
        ))}
      </Riel>
    </section>
  );
};
