import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { salaStep } from "@/app/ver-juntos/sala/step";

const ROOM = "sala-fil-i83-2";

describe("salaStep", () => {
  it("shows the room with «Entrar a deslizar» while nobody joined yet", () => {
    assert.deepEqual(salaStep(ROOM, { state: "esperando-invitado", mine: 0, total: 24 }), {
      redirect: null,
      action: { label: "Entrar a deslizar", href: `/ver-juntos/deslizar?sala=${ROOM}` },
    });
  });

  it("keeps the room screen while swiping, with the button to the cards", () => {
    const step = salaStep(ROOM, { state: "votando", mine: 5, total: 24 });
    assert.equal(step.redirect, null);
    assert.equal(step.action.label, "Seguir deslizando");
    assert.equal(step.action.href, `/ver-juntos/deslizar?sala=${ROOM}`);
  });

  it("sends the host who swiped every card before the guest joined to wait", () => {
    const step = salaStep(ROOM, { state: "esperando-invitado", mine: 24, total: 24 });
    assert.equal(step.redirect, null);
    assert.equal(step.action.href, `/ver-juntos/espera?sala=${ROOM}`);
  });

  it("goes straight to waiting for the other one and to the result", () => {
    assert.equal(salaStep(ROOM, { state: "esperando-al-otro", mine: 24, total: 24 }).redirect, `/ver-juntos/espera?sala=${ROOM}`);
    assert.equal(salaStep(ROOM, { state: "resultado", mine: 24, total: 24 }).redirect, `/ver-juntos/resultado?sala=${ROOM}`);
  });
});
