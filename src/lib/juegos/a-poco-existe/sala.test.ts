import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { APE_RESERVE, skip, type ApeFilm, type ApeState } from "./core";
import {
  aPocoExisteSala as juego,
  repartoDeSala,
  type ApeButaca,
} from "./sala";

const BUTACAS: ApeButaca[] = ["Ana", "Beto", "Caro", "Dani"].map(
  (nombre, index) => ({
    id: `b${index}`,
    nombre,
    critter: index,
    seat: index,
  }),
);
const FILMS: ApeFilm[] = Array.from({ length: 30 }, (_, index) => ({
  tmdbId: 500 + index,
  title: `Real ${index}`,
  plot: `Trama real ${index}.`,
  year: 1960 + index,
}));
const T0 = 2_000_000;

const opened = () => juego.start(BUTACAS, 7, { films: FILMS }, T0);

const written = () => {
  let state = juego.apply(opened(), "b0", { type: "begin" }, T0);
  for (const butaca of BUTACAS) {
    for (const n of [1, 2]) {
      state = juego.apply(
        state,
        butaca.id,
        {
          type: "invent",
          title: `Invento ${butaca.id}-${n}`,
          plot: `Trata de ${butaca.id}-${n}.`,
        },
        T0 + 10,
      );
    }
  }
  return state;
};

describe("¿A poco existe?: la forma que pide la sala", () => {
  it("starts from the room's seats and a numeric seed, the same game every time", () => {
    const state = opened();
    assert.deepEqual(
      state.seats.map((seat) => seat.name),
      ["Ana", "Beto", "Caro", "Dani"],
    );
    assert.deepEqual(state, opened());
    assert.notDeepEqual(
      state.reserve,
      juego.start(BUTACAS, 8, { films: FILMS }, T0).reserve,
    );
  });

  it("tells the room the clock, the organizer's button and when it is over", () => {
    const rules = juego.view(opened(), { tipo: "pantalla" });
    assert.deepEqual(
      [rules?.reloj, rules?.sigue, rules?.fin],
      [null, "Empezar", false],
    );

    const vote = juego.view(written(), { tipo: "pantalla" });
    assert.equal(vote?.phase, "vote");
    assert.equal(vote?.sigue, "Cerrar la votación");
    assert.deepEqual(vote?.reloj, { hasta: T0 + 10 + 30_000, total: 30_000 });
    assert.equal(vote?.fin, false);
  });

  it("gives a phone the room's button only once that person has nothing left to do in the step", () => {
    let state = juego.apply(opened(), "b0", { type: "begin" }, T0);
    const boton = (s: ApeState, id: string) =>
      juego.view(s, { tipo: "butaca", id })?.sigue ?? null;
    // The phone has its own «Empezar», for anyone.
    assert.equal(boton(opened(), "b0"), null);
    assert.equal(boton(state, "b0"), null);
    for (const n of [1, 2]) {
      state = juego.apply(
        state,
        "b0",
        { type: "invent", title: `Mío ${n}`, plot: `De qué trata ${n}.` },
        T0 + 10,
      );
    }
    assert.equal(boton(state, "b0"), "Seguir sin esperar");
    assert.equal(boton(state, "b1"), null);

    const voting = written();
    const card = voting.deck[voting.turn]!;
    const author = card.kind === "invented" ? card.author : null;
    const voter = BUTACAS.find((butaca) => butaca.id !== author)!.id;
    assert.equal(boton(voting, voter), null);
    const voted = juego.apply(
      voting,
      voter,
      { type: "vote", card: voting.turn, vote: "exists" },
      T0 + 20,
    );
    assert.equal(boton(voted, voter), "Cerrar la votación");
    // Whoever wrote the film does not vote: nothing to wait for on their phone.
    if (author) assert.equal(boton(voting, author), "Cerrar la votación");
  });

  it("says people are still answering while they write and vote, whoever has the button", () => {
    const begun = juego.apply(opened(), "b0", { type: "begin" }, T0);
    const contesta = (s: ApeState) => [
      juego.view(s, { tipo: "pantalla" })?.contesta,
      juego.view(s, { tipo: "butaca", id: "b1" })?.contesta,
    ];
    assert.deepEqual(contesta(opened()), [false, false]);
    assert.deepEqual(contesta(begun), [true, true]);
    assert.deepEqual(contesta(written()), [true, true]);
    assert.deepEqual(contesta(juego.skip(written(), T0 + 50)), [false, false]);
  });

  it("deals real films the room has not seen, the same for the same seed", () => {
    const first = repartoDeSala(FILMS, 7);
    assert.equal(first.contenido.films.length, APE_RESERVE);
    assert.deepEqual(first, repartoDeSala(FILMS, 7));
    assert.equal(new Set(first.usados).size, APE_RESERVE);

    const second = repartoDeSala(FILMS, 8, first.usados);
    assert.equal(second.contenido.films.length, APE_RESERVE);
    assert.ok(second.usados.every((id) => !first.usados.includes(id)));

    // With too few unseen films left, it deals from the whole pool again.
    const seen = [...first.usados, ...second.usados];
    const third = repartoDeSala(FILMS, 9, seen);
    assert.equal(third.contenido.films.length, APE_RESERVE);

    // What it sets aside is what the game keeps in reserve.
    const state = juego.start(BUTACAS, 7, first.contenido, T0);
    assert.deepEqual(
      state.reserve.map((film) => film.tmdbId).sort(),
      first.contenido.films.map((film) => film.tmdbId).sort(),
    );
  });

  it("answers null to someone who is not sitting in this game", () => {
    assert.equal(juego.view(opened(), { tipo: "butaca", id: "nadie" }), null);
  });

  it("lets the organizer walk the whole game with the advance button", () => {
    let state: ApeState = opened();
    const seen: string[] = [];
    for (let taps = 0; taps < 200 && state.phase !== "end"; taps += 1) {
      seen.push(state.phase);
      const next = juego.skip(state, T0 + taps * 1000);
      assert.notEqual(next, state, `stuck in ${state.phase}`);
      state = next;
    }
    assert.equal(state.phase, "end");
    assert.deepEqual(seen.slice(0, 2), ["rules", "write"]);
    const end = juego.view(state, { tipo: "pantalla" });
    assert.deepEqual([end?.reloj, end?.sigue, end?.fin], [null, null, true]);
    assert.equal(juego.skip(state, T0 + 999_999), state);
  });

  it("starts the next clock at the moment of the skip, and keeps what was already sent", () => {
    let state = juego.apply(opened(), "b0", { type: "begin" }, T0);
    state = juego.apply(
      state,
      "b2",
      { type: "invent", title: "Uno", plot: "De qué trata uno." },
      T0 + 5,
    );
    const cut = skip(state, T0 + 20_000);
    assert.equal(cut.phase, "vote");
    assert.equal(cut.deadline, T0 + 20_000 + cut.timing.voteMs);
    assert.ok(
      cut.deck.some((card) => card.kind === "invented" && card.title === "Uno"),
    );
  });
});
