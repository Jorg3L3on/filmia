import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { juegaAhora, type AhoraDiaria } from "@/lib/juegos/portada-ahora";
import type { TeTocaItem } from "@/lib/juegos/retos/store";

const diaria = (id: string, state: AhoraDiaria["state"]): AhoraDiaria => ({ id, name: id, href: `/extras/${id}`, state });
const reto = { id: "r1" } as unknown as TeTocaItem;

describe("juegaAhora (FIL-I76 paso 1, versión simple)", () => {
  it("offers the waiting reto first", () => {
    const ahora = juegaAhora({ teToca: [reto], diarias: [diaria("mayor", "new")], everPlayed: true });
    assert.equal(ahora.kind, "reto");
  });

  it("offers the first daily still to play when no reto waits", () => {
    const ahora = juegaAhora({ teToca: [], diarias: [diaria("mayor", "played"), diaria("detalle", "new")], everPlayed: true });
    assert.deepEqual(ahora, { kind: "diaria", diaria: diaria("detalle", "new") });
  });

  it("closes the day when every daily is played", () => {
    const ahora = juegaAhora({ teToca: [], diarias: [diaria("mayor", "played")], everPlayed: true });
    assert.equal(ahora.kind, "cerrado");
  });

  it("invites a person who never played", () => {
    const ahora = juegaAhora({ teToca: [], diarias: [diaria("mayor", "new")], everPlayed: false });
    assert.deepEqual(ahora, { kind: "primera", diaria: diaria("mayor", "new") });
  });
});
