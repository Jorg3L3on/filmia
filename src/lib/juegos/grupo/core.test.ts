import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildChain,
  cleanName,
  currentCategory,
  currentPair,
  estimateMinutes,
  filmsOfTheNight,
  filmsPerCategory,
  formatBoxOffice,
  formatOscars,
  formatRuntime,
  GRUPO_CATEGORIES,
  GRUPO_CATEGORY_IDS,
  GRUPO_STEPS_PER_CATEGORY,
  grupoReducer,
  oscarsWon,
  parseStoredPartida,
  podium,
  splitNames,
  startPartida,
  type GrupoAction,
  type GrupoCandidate,
  type GrupoDecks,
  type GrupoFilm,
  type GrupoState,
} from "@/lib/juegos/grupo/core";

/** 200 fictitious films with spread-out numbers and some deliberate ties. */
const pool: GrupoCandidate[] = Array.from({ length: 200 }, (_, index) => ({
  id: `c${String(index).padStart(3, "0")}`,
  name: `Película ${index}`,
  year: 1970 + (index % 55),
  posterPath: `/p${index}.jpg`,
  posterAmbient: null,
  imdbRating: 5 + ((index * 7) % 40) / 10,
  imdbVotes: 30_000 + index * 2_000,
  runtimeMinutes: 80 + ((index * 11) % 90),
  revenueUsd: index % 9 === 0 ? 0 : (index % 50) * 20_000_000 + 2_000_000,
  awards: index % 5 === 0 ? `Won ${(index % 7) + 1} Oscars. 3 wins & 4 nominations total` : index % 3 === 0 ? "Nominated for 2 Oscars." : "N/A",
}));

/** A tiny deck with known numbers: 10, 20, 15, 30, 5, … (alternating up and down). */
const film = (id: string, value: number): GrupoFilm => ({ id, name: id, year: 2000, posterPath: `/${id}.jpg`, posterAmbient: null, value });
const chain = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => film(`${prefix}${index}`, index % 2 === 0 ? 100 + index : 10 + index));

const decks = (count = 41): GrupoDecks => Object.fromEntries(GRUPO_CATEGORY_IDS.map((category) => [category, chain(category, count)]));

const start = (names = ["Ana", "Beto", "Caro"], length: "corta" | "normal" | "libre" = "corta", count = 41) =>
  startPartida({ id: "p1", setup: { names, categories: [...GRUPO_CATEGORY_IDS], length, fame: "todos" }, decks: decks(count) });

const run = (state: GrupoState, ...actions: GrupoAction[]) => actions.reduce(grupoReducer, state);

/** The right answer on screen. */
const truth = (state: GrupoState) => {
  const [left, right] = currentPair(state)!;
  return right.value > left.value ? "higher" : "lower";
};
const wrong = (state: GrupoState) => (truth(state) === "higher" ? "lower" : "higher");
const hit = (state: GrupoState) => run(state, { type: "answer", guess: truth(state) }, { type: "next" });
const miss = (state: GrupoState) => run(state, { type: "answer", guess: wrong(state) }, { type: "next" });

describe("grupo/formats", () => {
  it("writes box office, runtime and Oscars the way the screens show them", () => {
    assert.equal(formatBoxOffice(1_446_938_421), "$1,447 M");
    assert.equal(formatBoxOffice(976_000_000), "$976 M");
    assert.equal(formatBoxOffice(4_210_000), "$4.2 M");
    assert.equal(formatRuntime(151), "2 h 31 min");
    assert.equal(formatRuntime(45), "45 min");
    assert.equal(formatRuntime(120), "2 h");
    assert.equal(formatOscars(0), "Ninguno");
    assert.equal(formatOscars(1), "1 Óscar");
    assert.equal(formatOscars(11), "11 Óscares");
  });

  it("counts Óscares won from OMDb, nominations as zero", () => {
    assert.equal(oscarsWon("Won 11 Oscars. 126 wins & 83 nominations total"), 11);
    assert.equal(oscarsWon("Won 7 Oscars. 370 wins & 378 nominations total"), 7);
    assert.equal(oscarsWon("Nominated for 1 Oscar. 71 wins & 133 nominations total"), 0);
    assert.equal(oscarsWon("Won 2 Golden Globes. 10 wins total"), 0);
    assert.equal(oscarsWon("N/A"), 0);
    assert.equal(oscarsWon(null), null);
  });

  it("phrases the revealed difference", () => {
    assert.equal(GRUPO_CATEGORIES.taquilla.difference(976_000_000, 1_446_000_000), "$470 M más");
    assert.equal(GRUPO_CATEGORIES.duracion.difference(151, 139), "12 min menos");
    assert.equal(GRUPO_CATEGORIES.oscares.difference(0, 1), "1 Óscar más");
    assert.equal(GRUPO_CATEGORIES.imdb.difference(8.2, 6.8), "1.4 peor");
  });
});

describe("grupo/setup", () => {
  it("cleans names and splits a pasted list without duplicates", () => {
    assert.equal(cleanName("  Ana   María  "), "Ana María");
    assert.deepEqual(splitNames("Ana, Beto;caro\nAna ,  ,Dani", ["CARO"]), ["Ana", "Beto", "Dani"]);
  });

  it("estimates about a minute per answer, none for «Libre»", () => {
    assert.equal(estimateMinutes({ categories: [...GRUPO_CATEGORY_IDS], length: "corta" }), 40);
    assert.equal(estimateMinutes({ categories: [...GRUPO_CATEGORY_IDS], length: "normal" }), 80);
    assert.equal(estimateMinutes({ categories: ["imdb"], length: "corta" }), 10);
    assert.equal(estimateMinutes({ categories: [...GRUPO_CATEGORY_IDS], length: "libre" }), null);
  });
});

describe("grupo/buildChain", () => {
  for (const category of GRUPO_CATEGORY_IDS) {
    it(`${category}: never repeats a film nor asks a pair too close to call`, () => {
      const def = GRUPO_CATEGORIES[category];
      const out = buildChain({ pool, category, seed: "s", length: filmsPerCategory("normal"), minVotes: 25_000 });
      assert.ok(out.length >= 10, `only ${out.length} films`);
      assert.equal(new Set(out.map((each) => each.id)).size, out.length);
      for (let index = 1; index < out.length; index += 1) {
        assert.ok(!def.isTooClose(out[index - 1]!.value, out[index]!.value), `pair ${index} too close`);
      }
    });
  }

  it("is the same for the same seed and leaves out what a category cannot use", () => {
    const a = buildChain({ pool, category: "taquilla", seed: "x", length: 20, minVotes: 25_000 });
    const b = buildChain({ pool, category: "taquilla", seed: "x", length: 20, minVotes: 25_000 });
    assert.deepEqual(a, b);
    assert.ok(a.every((each) => each.value >= 1_000_000), "TMDB's 0 is never a box office");
  });

  it("respects the fame floor", () => {
    const out = buildChain({ pool, category: "imdb", seed: "x", length: 300, minVotes: 300_000 });
    const allowed = new Set(pool.filter((each) => (each.imdbVotes ?? 0) >= 300_000).map((each) => each.id));
    assert.ok(out.length > 0 && out.every((each) => allowed.has(each.id)));
  });
});

describe("grupo/reducer", () => {
  it("starts on the first category card with everyone at zero", () => {
    const state = start();
    assert.equal(state.phase, "intro");
    assert.equal(currentCategory(state), "taquilla");
    assert.deepEqual(state.players.map((player) => [player.name, player.points]), [["Ana", 0], ["Beto", 0], ["Caro", 0]]);
  });

  it("a hit is +3 and the same person keeps going; a miss costs nothing and passes the turn", () => {
    let state = run(start(), { type: "begin" });
    state = hit(state);
    assert.equal(state.players[0]!.points, 3);
    assert.equal(state.players[0]!.streak, 1);
    assert.equal(state.turn, 0);
    state = hit(state);
    assert.equal(state.players[0]!.points, 6);
    state = run(state, { type: "answer", guess: wrong(state) });
    assert.equal(state.last?.ok, false);
    assert.equal(state.last?.streak, 2);
    assert.equal(state.last?.turnPoints, 6);
    state = run(state, { type: "next" });
    assert.equal(state.players[0]!.points, 6, "a miss never subtracts");
    assert.equal(state.players[0]!.streak, 0);
    assert.equal(state.players[0]!.best, 2);
    assert.equal(state.turn, 1);
    assert.equal(state.turnPoints, 0);
  });

  it("chains the films: the revealed one is shown next", () => {
    let state = run(start(), { type: "begin" });
    const [, hidden] = currentPair(state)!;
    state = miss(state);
    assert.equal(currentPair(state)![0].id, hidden.id);
  });

  it("changes category every 10 films, then round, and ends on its own", () => {
    let state = run(start(["Ana", "Beto"], "corta"), { type: "begin" });
    for (let answer = 0; answer < GRUPO_STEPS_PER_CATEGORY; answer += 1) state = miss(state);
    assert.equal(state.phase, "intro");
    assert.equal(currentCategory(state), "duracion");
    for (let stint = 0; stint < 3; stint += 1) {
      state = run(state, { type: "begin" });
      for (let answer = 0; answer < GRUPO_STEPS_PER_CATEGORY; answer += 1) state = hit(state);
    }
    assert.equal(state.phase, "end");
  });

  it("a «Normal» partida plays two rounds", () => {
    let state = start(["Ana"], "normal");
    let stints = 0;
    while (state.phase !== "end" && stints < 20) {
      state = run(state, { type: "begin" });
      for (let answer = 0; answer < GRUPO_STEPS_PER_CATEGORY; answer += 1) state = hit(state);
      stints += 1;
    }
    assert.equal(stints, 8);
    assert.equal(state.players[0]!.points, 8 * GRUPO_STEPS_PER_CATEGORY * 3);
  });

  it("ends when the decks run out", () => {
    let state = run(start(["Ana"], "libre", 4), { type: "begin" });
    for (let guard = 0; guard < 40 && state.phase !== "end"; guard += 1) {
      state = state.phase === "intro" ? run(state, { type: "begin" }) : hit(state);
    }
    assert.equal(state.phase, "end");
    assert.equal(state.players[0]!.points, 4 * 3 * 3);
  });

  it("undoes exactly the last answer, only before the next film", () => {
    const before = run(start(), { type: "begin" });
    const answered = run(before, { type: "answer", guess: truth(before) });
    const undone = run(answered, { type: "undo" });
    assert.equal(undone.phase, "ask");
    assert.deepEqual(undone.players, before.players);
    assert.equal(undone.turnPoints, before.turnPoints);
    const moved = run(answered, { type: "next" });
    assert.equal(run(moved, { type: "undo" }), moved, "nothing to undo after the next film");
  });

  it("never shows a film twice in the night, even across a restart", () => {
    let state = run(start(["Ana", "Beto"], "normal"), { type: "begin" });
    for (let answer = 0; answer < 15; answer += 1) state = state.phase === "intro" ? run(state, { type: "begin" }) : miss(state);
    const firstNight = new Set(state.shown);
    state = run(state, { type: "restart" }, { type: "begin" });
    assert.equal(state.phase, "ask");
    assert.ok(state.players.every((player) => player.points === 0 && player.best === 0));
    const [, right] = currentPair(state)!;
    assert.ok(!firstNight.has(right.id), "the new pair's hidden film is new");
    assert.equal(new Set(state.shown).size, state.shown.length);
  });

  it("the gear: ±3 never below zero, turn, add, remove, reorder", () => {
    let state = run(start(), { type: "begin" });
    const [ana, beto, caro] = state.players;
    state = run(state, { type: "adjust", playerId: beto!.id, delta: 3 }, { type: "adjust", playerId: ana!.id, delta: -3 });
    assert.deepEqual(state.players.map((player) => player.points), [0, 3, 0]);
    state = run(state, { type: "give-turn", playerId: caro!.id });
    assert.equal(state.turn, 2);
    state = run(state, { type: "add-player", name: "Dani" }, { type: "add-player", name: "dani" });
    assert.deepEqual(state.players.map((player) => player.name), ["Ana", "Beto", "Caro", "Dani"]);
    state = run(state, { type: "remove-player", playerId: caro!.id });
    assert.equal(state.players[state.turn]!.name, "Dani", "the turn goes to whoever came next");
    state = run(state, { type: "move-player", playerId: ana!.id, by: 1 });
    assert.deepEqual(state.players.map((player) => player.name), ["Beto", "Ana", "Dani"]);
    assert.equal(state.players[state.turn]!.name, "Dani", "reordering keeps the turn");
    const solo = run(start(["Ana"]), { type: "remove-player", playerId: "x" });
    assert.equal(run(solo, { type: "remove-player", playerId: solo.players[0]!.id }).players.length, 1);
  });

  it("«Otra categoría» keeps the turn and the streak", () => {
    let state = run(start(), { type: "begin" });
    state = hit(state);
    state = run(state, { type: "skip-category" });
    assert.equal(state.phase, "intro");
    assert.equal(currentCategory(state), "duracion");
    assert.equal(state.turn, 0);
    assert.equal(state.players[0]!.streak, 1);
  });

  it("«Otra categoría» during a reveal counts the answer first", () => {
    let state = run(start(), { type: "begin" });
    state = run(state, { type: "answer", guess: truth(state) }, { type: "skip-category" });
    assert.equal(state.players[0]!.points, 3);
    assert.equal(state.phase, "intro");
    assert.equal(state.undo, null);
  });

  it("«Terminar» goes to the podium from any phase", () => {
    assert.equal(run(start(), { type: "finish" }).phase, "end");
    assert.equal(run(start(), { type: "begin" }, { type: "finish" }).phase, "end");
  });
});

describe("grupo/podium and the night", () => {
  it("orders by points, then longest streak, then list order", () => {
    const players = [
      { id: "a", name: "Ana", points: 30, streak: 0, best: 2 },
      { id: "b", name: "Beto", points: 42, streak: 0, best: 3 },
      { id: "c", name: "Caro", points: 30, streak: 0, best: 4 },
      { id: "d", name: "Dani", points: 30, streak: 0, best: 2 },
    ];
    assert.deepEqual(podium(players).map((player) => [player.name, player.rank]), [["Beto", 1], ["Caro", 2], ["Ana", 3], ["Dani", 4]]);
  });

  it("lists the films of the night once each, in order", () => {
    let state = run(start(), { type: "begin" });
    state = miss(state);
    state = miss(state);
    const night = filmsOfTheNight(state);
    assert.deepEqual(night.map((each) => each.id), ["taquilla0", "taquilla1", "taquilla2", "taquilla3"]);
  });
});

describe("grupo/parseStoredPartida", () => {
  it("restores a saved partida in any phase and plays on", () => {
    let state = run(start(), { type: "begin" });
    for (const phase of ["ask", "reveal", "intro", "end"] as const) {
      if (phase === "reveal") state = run(state, { type: "answer", guess: "higher" });
      if (phase === "intro") state = run(state, { type: "skip-category" });
      if (phase === "end") state = run(state, { type: "finish" });
      const restored = parseStoredPartida(JSON.stringify(state));
      assert.ok(restored, phase);
      assert.equal(restored.phase, phase);
      assert.deepEqual(restored, state);
    }
    const resumed = parseStoredPartida(JSON.stringify(run(start(), { type: "begin" })))!;
    assert.equal(run(resumed, { type: "answer", guess: truth(resumed) }).phase, "reveal");
  });

  it("drops anything else", () => {
    assert.equal(parseStoredPartida(null), null);
    assert.equal(parseStoredPartida("{"), null);
    assert.equal(parseStoredPartida(JSON.stringify({ v: 2 })), null);
    assert.equal(parseStoredPartida(JSON.stringify({ ...start(), turn: 9 })), null);
  });
});
