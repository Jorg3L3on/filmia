"use client";

import { Component, type ReactNode } from "react";

/**
 * One part of the portada that fails alone (FIL-I76-4): if what it draws throws, only that part
 * says so and the rest of Extras still shows. The page already turns each game's failed read into
 * a quiet state; this catches what goes wrong while drawing.
 */
class Parte extends Component<{ nombre: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p role="status" className="rounded-2xl border border-line px-3 py-3 text-sm text-fog" data-juegos="parte-fallo">
        {this.props.nombre} no cargó. Vuelve a abrir Extras en un momento.
      </p>
    );
  }
}

/**
 * The layout of Extras' portada (FIL-IDEA37): the «Juega ahora» card, the three compact lists and
 * the closing line. One column on a phone; on desktop the card left (it stays in view while the
 * lists scroll) and the lists right, with the closing line under both.
 */
export const PortadaLayout = ({ juegaAhora, listas, linea }: { juegaAhora: ReactNode; listas: ReactNode; linea: ReactNode }) => (
  <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8" data-juegos="portada">
    <div className="lg:sticky lg:top-4" data-juegos="portada-izquierda">
      <Parte nombre="La tarjeta de hoy">{juegaAhora}</Parte>
    </div>
    <div className="flex flex-col gap-5" data-juegos="portada-derecha">
      <Parte nombre="Esta lista">{listas}</Parte>
    </div>
    <div className="border-t border-line pt-3 lg:col-span-2">
      <Parte nombre="Lo que viene">{linea}</Parte>
    </div>
  </div>
);
