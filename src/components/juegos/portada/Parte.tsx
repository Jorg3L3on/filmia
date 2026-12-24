"use client";

import { Component, type ReactNode } from "react";

/**
 * One part of the portada that fails alone (FIL-I76-4): if what it draws throws, only that part
 * says so and the rest of Extras still shows. The page already turns each game's failed read into
 * a quiet state; this catches what goes wrong while drawing.
 */
export class Parte extends Component<{ nombre: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p role="status" className="ex-fallo" data-extras="parte-fallo">
        {this.props.nombre} no cargó. Vuelve a abrir Extras en un momento.
      </p>
    );
  }
}
