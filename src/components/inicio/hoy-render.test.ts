import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { AvisoTuTurno } from "@/components/inicio/AvisoTuTurno";
import { HoyBoletos } from "@/components/inicio/HoyBoletos";

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
const render = (node: ReactElement) =>
  renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router }, node));

describe("Inicio: Hoy y el aviso (FIL-I85-2)", () => {
  it("muestra «No pudimos cargar lo de hoy» con Reintentar solo en el bloque de Hoy", () => {
    const html = render(createElement(HoyBoletos, { boletos: null }));
    assert.match(html, /No pudimos cargar lo de hoy/);
    assert.match(html, /Reintentar/);
    assert.match(html, /Hoy/);
  });

  it("pinta cada boleto con su estado y su destino", () => {
    const html = render(
      createElement(HoyBoletos, {
        boletos: [
          { id: "tanda", name: "La tanda", estado: "3 de 5", href: "/extras/tanda", posters: [], glyph: "tanda", activo: true },
          { id: "diaria", name: "La línea", estado: "A medias", href: "/extras/linea", posters: [], glyph: "linea", activo: true },
        ],
      }),
    );
    assert.match(html, /href="\/extras\/tanda"/);
    assert.match(html, /3 de 5/);
    assert.match(html, /href="\/extras\/linea"/);
    assert.doesNotMatch(html, /Reintentar/);
  });

  it("no pinta nada sin aviso y lleva Responder al reto cuando hay uno", () => {
    assert.equal(renderToStaticMarkup(createElement(AvisoTuTurno, { aviso: null })), "");
    const html = renderToStaticMarkup(
      createElement(AvisoTuTurno, {
        aviso: { kind: "turno", initial: "D", juego: "trivia", eyebrow: "Tu turno · 9 h", title: "Dani · Duelo de trivia", puntos: 8, puntosLabel: "8 de 10", fraction: 0.2, boton: "Responder", href: "/extras/retos/r1" },
      }),
    );
    assert.match(html, /Responder/);
    assert.match(html, /href="\/extras\/retos\/r1"/);
    assert.match(html, /8 de 10/);
  });
});
