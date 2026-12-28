import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { premiereToast } from "./premiere-toast";

/** FIL-149 (02-15): «Avísame» answers that a warning comes, not only that it was saved. */
describe("the toast of «Avísame» on a person's coming film", () => {
  const today = "2026-12-28";
  const film = { kind: "MOVIE" as const, name: "La Odisea", date: "2027-07-16" };

  it("says it is in Quiero ver and that a warning comes", () => {
    assert.deepEqual(premiereToast(film, today, true), {
      title: "Añadida a Quiero ver",
      description: "Te avisamos cuando se estrene «La Odisea».",
      needsPush: false,
    });
  });

  it("with the warnings off on this phone, says where to turn them on", () => {
    const toast = premiereToast(film, today, false);
    assert.equal(toast?.needsPush, true);
    assert.match(toast?.description ?? "", /Enciende los avisos en Perfil/);
  });

  it("anything already out, undated or a series keeps the usual toast", () => {
    assert.equal(premiereToast({ ...film, date: today }, today, true), null);
    assert.equal(premiereToast({ ...film, date: null }, today, true), null);
    assert.equal(premiereToast({ ...film, kind: "SERIES" }, today, true), null);
  });
});
