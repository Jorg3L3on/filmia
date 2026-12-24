import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canSwap,
  currentPair,
  duelRivals,
  GRUPO_DUEL_POINTS,
  GRUPO_PHOTO_BONUS,
  GRUPO_STEPS_PER_CATEGORY,
  grupoReducer,
  hasExtras,
  isFinal,
  isGolden,
  multiplierOf,
  nextWorth,
  parseStoredPartida,
  startPartida,
  type GrupoAction,
  type GrupoCategoryId,
  type GrupoFilm,
  type GrupoMode,
  type GrupoState,
} from "@/lib/juegos/grupo/core";
import { boletosOf } from "@/lib/juegos/grupo/mesa";

/**
 * The version 2 rules (FIL-I97): the rebound, the wildcards, golden films, «foto finish» and the
 * «función final». `core.fuzz.test.ts` plays them at random; here each one is told on its own.
 */

const film = (id: string, value: number): GrupoFilm => ({ id, name: id, year: 2000, posterPath: `/${id}.jpg`, posterAmbient: null, value });
/** Numbers far apart, up and down: never a «foto finish». */
const far = (prefix: string, count = 30) => Array.from({ length: count }, (_, index) => film(`${prefix}${index}`, index % 2 === 0 ? 100 + index : 10 + index));

const CATEGORIES: GrupoCategoryId[] = ["duracion", "taquilla"];
const build = (id: string, names: string[], mode: GrupoMode, decks = { duracion: far("d"), taquilla: far("t") }) =>
  startPartida({ id, setup: { names, categories: CATEGORIES, length: "corta", fame: "todos", mode }, decks });

/** The same partida with the question `at` films into the stint on screen: only to ask `isGolden` about it. */
const peek = (state: GrupoState, category: GrupoCategoryId, at: number): GrupoState => ({
  ...state,
  categoryIndex: state.categories.indexOf(category),
  step: at,
  cursor: { ...state.cursor, [category]: at },
});
const goldenAt = (state: GrupoState) => CATEGORIES.map((category) => Array.from({ length: GRUPO_STEPS_PER_CATEGORY }, (_, at) => isGolden(peek(state, category, at))));

/** A partida without a single golden film in its first category, so its numbers are the plain ones. */
const start = (names = ["Ana", "Beto", "Caro"], mode: GrupoMode = "bote", decks?: Parameters<typeof build>[3]) => {
  for (let index = 0; index < 500; index += 1) {
    const state = build(`calma-${index}`, names, mode, decks);
    if (!goldenAt(state)[0]!.some(Boolean)) return state;
  }
  throw new Error("no calm partida");
};

const run = (state: GrupoState, ...actions: GrupoAction[]) => actions.reduce(grupoReducer, state);
/** The same partida as one saved before these rules: it never got the mark. */
const before = (state: GrupoState): GrupoState => {
  const saved = { ...state };
  delete saved.rules;
  return saved;
};
const truth = (state: GrupoState) => {
  const [left, right] = currentPair(state)!;
  return right.value > left.value ? ("higher" as const) : ("lower" as const);
};
const up = (state: GrupoState) => (state.phase === "intro" ? run(state, { type: "begin" }) : state.phase === "turn" ? run(state, { type: "start-turn" }) : state);
const answer = (state: GrupoState, ok: boolean) => {
  const asking = up(state);
  return run(asking, { type: "answer", guess: ok ? truth(asking) : truth(asking) === "higher" ? "lower" : "higher" });
};
const hit = (state: GrupoState) => up(run(answer(state, true), { type: "next" }));
const miss = (state: GrupoState) => run(answer(state, false), { type: "next" });
const bank = (state: GrupoState) => run(answer(state, true), { type: "bank" });
const named = (state: GrupoState, name: string) => state.players.find((player) => player.name === name)!;
const playing = (state: GrupoState) => state.players[state.turn]!.name;

describe("grupo v2/el rebote", () => {
  it("a miss with a pot passes it to whoever follows, for one answer", () => {
    let state = miss(hit(hit(start())));
    assert.equal(state.phase, "turn");
    assert.equal(playing(state), "Beto");
    assert.equal(state.steal, 3, "1 + 2 were at stake");
    assert.deepEqual(state.recap, { playerId: named(state, "Ana").id, kind: "lost", points: 3, ladder: [1, 2] });
    assert.equal(nextWorth(state), 3);
    state = answer(state, true);
    assert.equal(state.last?.steal, true);
    assert.equal(named(state, "Beto").points, 3, "a rebound pays at once");
    assert.equal(named(state, "Ana").points, 0);
    assert.deepEqual(state.bestSteal, { playerId: named(state, "Beto").id, team: null, points: 3 });
    assert.equal(run(state, { type: "bank" }), state, "nothing to stand on after a rebound");
  });

  it("then the same person plays their own turn, from +1", () => {
    let state = run(answer(miss(hit(hit(start()))), true), { type: "next" });
    assert.equal(state.phase, "ask", "no «Le toca a…» in between");
    assert.equal(playing(state), "Beto");
    assert.equal(state.steal, 0);
    assert.equal(nextWorth(state), 1);
    state = bank(state);
    assert.equal(named(state, "Beto").points, 4);
    assert.equal(playing(state), "Caro");
  });

  it("a missed rebound burns the pot, and its miss opens no other", () => {
    const state = run(answer(miss(hit(hit(start()))), false), { type: "next" });
    assert.deepEqual(state.players.map((player) => player.points), [0, 0, 0]);
    assert.equal(playing(state), "Beto");
    assert.equal(state.steal, 0);
    assert.equal(state.phase, "ask");
    assert.deepEqual(state.recap, { playerId: named(state, "Beto").id, kind: "failed", points: 3 });
  });

  it("nothing to bounce without a pot, alone, in «Clásico» or in a partida saved before", () => {
    assert.equal(miss(start()).steal, 0, "an empty pot");
    assert.equal(miss(hit(start(["Ana"]))).steal, 0, "alone");
    assert.equal(miss(hit(start(["Ana", "Beto"], "clasico"))).steal, 0, "«Clásico»");
    const saved = before(start());
    assert.equal(hasExtras(saved), false);
    const old = miss(hit(hit(parseStoredPartida(JSON.stringify(saved))!)));
    assert.equal(old.steal, 0, "the rules it started with");
    assert.equal(playing(old), "Beto");
  });

  it("the settings: the rebound never goes back to whoever lost it", () => {
    const pending = miss(hit(hit(start())));
    const ana = named(pending, "Ana").id;
    assert.equal(run(pending, { type: "give-turn", playerId: named(pending, "Caro").id }).steal, 3, "anyone else may take it");
    assert.equal(run(pending, { type: "give-turn", playerId: ana }).steal, 0);
    assert.equal(run(pending, { type: "remove-player", playerId: ana }).steal, 0, "it leaves with them");
    assert.equal(run(pending, { type: "remove-player", playerId: named(pending, "Beto").id }).steal, 0, "and with whoever was about to answer it");
    assert.equal(run(pending, { type: "finish" }).players.reduce((sum, player) => sum + player.points, 0), 0);
  });

  it("the ladder keeps what each hit of the turn was worth", () => {
    let state = hit(hit(start()));
    assert.deepEqual(state.ladder, [1, 2]);
    assert.equal(state.turnPoints, 3);
    state = bank(state);
    assert.deepEqual(state.ladder, []);
  });
  it("a dropped pot goes to the rebound with its own ladder, doubles included", () => {
    // Two hits, the second one worth double: 1 + 4, not the plain 1 + 2 + … of a pot of five.
    const two = hit(hit(start(["Ana", "Beto"])));
    const doubled: GrupoState = { ...two, ladder: [1, 4], turnPoints: 5 };
    const card = miss(doubled);
    assert.equal(card.steal, 5);
    assert.deepEqual(card.recap?.ladder, [1, 4]);
    assert.deepEqual(boletosOf(card, { asking: false, settled: false }).map((ticket) => ticket.value), ["+1", "+4"]);
    // A partida that kept no ladder still draws the plain steps.
    assert.deepEqual(boletosOf({ ...card, steal: 3, recap: { ...card.recap!, ladder: undefined } }, { asking: false, settled: false }).map((ticket) => ticket.value), ["+1", "+2"]);
  });
});

describe("grupo v2/película dorada", () => {
  /** A partida whose first category has a golden question, and where it is. */
  const golden = (mode: GrupoMode, names = ["Ana"]) => {
    for (let index = 0; index < 500; index += 1) {
      const state = build(`oro-${index}`, names, mode);
      const at = goldenAt(state)[0]!.findIndex(Boolean);
      if (at >= 2) return { state, at };
    }
    throw new Error("no golden partida");
  };

  it("is never the first question of a category", () => {
    for (let index = 0; index < 200; index += 1) for (const row of goldenAt(build(`p-${index}`, ["Ana"], "bote"))) assert.equal(row[0], false);
  });

  it("comes about once in seven, the same ones every time for a partida", () => {
    let count = 0;
    for (let index = 0; index < 200; index += 1) count += goldenAt(build(`p-${index}`, ["Ana"], "bote")).flat().filter(Boolean).length;
    const share = count / (200 * 2 * (GRUPO_STEPS_PER_CATEGORY - 1));
    assert.ok(share > 0.1 && share < 0.19, `${share}`);
    assert.deepEqual(goldenAt(build("p-7", ["Ana"], "bote")), goldenAt(build("p-7", ["Ana", "Beto"], "equipos")));
  });

  it("is worth double, in the pot and in «Clásico», and the table sees it coming", () => {
    for (const mode of ["bote", "clasico"] as const) {
      const { state: fresh, at } = golden(mode);
      let state = up(fresh);
      for (let step = 0; step < at - 1; step += 1) state = hit(state);
      assert.equal(isGolden(state), false);
      state = answer(state, true);
      assert.equal(isGolden(state, 1), true, "the next one, while deciding");
      state = up(run(state, { type: "next" }));
      assert.equal(isGolden(state), true);
      assert.equal(multiplierOf(state), 2);
      const base = mode === "bote" ? at + 1 : 3;
      assert.equal(nextWorth(state), base * 2);
      state = answer(state, true);
      assert.equal(state.last?.golden, true);
      assert.equal(state.last?.worth, base * 2);
      assert.equal(state.ladder?.at(-1), base * 2);
    }
  });

  it("a rebound is never golden", () => {
    const { state: fresh, at } = golden("bote", ["Ana", "Beto"]);
    let state = up(fresh);
    for (let step = 0; step < at - 1; step += 1) state = hit(state);
    state = up(miss(state));
    assert.ok(state.steal > 0);
    assert.equal(isGolden(state), false);
    assert.equal(nextWorth(state), state.steal);
    assert.equal(answer(state, true).last?.golden, undefined);
  });
});

describe("grupo v2/foto finish", () => {
  /** Duración: the first two are 5 minutes apart (asked, but only just); the rest are far. */
  const close = () => ({ duracion: [film("a", 120), film("b", 125), ...far("d")], taquilla: far("t") });

  it("a hit on two numbers almost level adds its bonus; nobody is told before answering", () => {
    const asking = up(start(["Ana", "Beto"], "bote", close()));
    assert.equal(nextWorth(asking), 1, "the table shows the plain worth");
    const state = answer(asking, true);
    assert.equal(state.last?.photo, true);
    assert.equal(state.last?.worth, 1 + GRUPO_PHOTO_BONUS);
    assert.equal(state.turnPoints, 1 + GRUPO_PHOTO_BONUS);
    assert.deepEqual(state.ladder, [1 + GRUPO_PHOTO_BONUS]);
    assert.equal(named(state, "Ana").photos, 1);
    const classic = answer(start(["Ana"], "clasico", close()), true);
    assert.equal(named(classic, "Ana").points, 3 + GRUPO_PHOTO_BONUS);
  });

  it("a miss gets nothing for it, and far numbers are not one", () => {
    const missed = answer(start(["Ana", "Beto"], "bote", close()), false);
    assert.equal(missed.last?.photo, true);
    assert.equal(missed.turnPoints, 0);
    assert.equal(named(missed, "Ana").photos, 0);
    assert.equal(answer(start(), true).last?.photo, undefined);
  });

  it("undo takes the bonus back", () => {
    const before = up(start(["Ana", "Beto"], "bote", close()));
    const after = run(answer(before, true), { type: "undo" });
    assert.deepEqual(after.players, before.players);
    assert.deepEqual(after.ladder, []);
  });
});

describe("grupo v2/comodines", () => {
  it("«Cambio» brings another hidden film, once per person and never on a rebound", () => {
    const asking = up(start());
    const [shown, hidden] = currentPair(asking)!;
    assert.equal(canSwap(asking), true);
    const swapped = run(asking, { type: "swap" });
    assert.equal(currentPair(swapped)![0].id, shown.id);
    assert.notEqual(currentPair(swapped)![1].id, hidden.id);
    assert.ok(!swapped.decks.duracion!.some((each) => each.id === hidden.id), "it never comes back");
    assert.ok(swapped.shown.includes(currentPair(swapped)![1].id));
    assert.equal(named(swapped, "Ana").swapped, true);
    assert.equal(canSwap(swapped), false);
    assert.equal(run(swapped, { type: "swap" }), swapped);
    // Beto's rebound: no wildcards; his own turn after it: his are still whole.
    const rebound = up(miss(hit(swapped)));
    assert.ok(rebound.steal > 0);
    assert.equal(canSwap(rebound), false);
    assert.equal(run(rebound, { type: "swap" }), rebound);
    assert.deepEqual(duelRivals(rebound), []);
    const own = run(answer(rebound, false), { type: "next" });
    assert.equal(canSwap(own), true);
  });

  it("«Cambio» skips a film that would tie or sit too close, and is off when there is none", () => {
    const tied = { duracion: [film("a", 120), film("b", 150), film("c", 121), film("e", 120), film("f", 90), ...far("d")], taquilla: far("t") };
    const swapped = run(up(start(["Ana", "Beto"], "bote", tied)), { type: "swap" });
    assert.equal(currentPair(swapped)![1].id, "f", "121 and 120 are within four minutes of 120");
    assert.deepEqual(swapped.decks.duracion!.slice(0, 3).map((each) => each.id), ["a", "f", "d0"]);
    const short = up(start(["Ana", "Beto"], "bote", { duracion: [film("a", 120), film("b", 150)], taquilla: far("t") }));
    assert.equal(canSwap(short), false);
    assert.equal(run(short, { type: "swap" }), short);
  });

  it("«Reto»: a hit takes 3 from the rival, a miss gives them 3", () => {
    // Beto has 6 to lose.
    let state = up(start());
    state = up(miss(state));
    state = up(bank(hit(hit(state))));
    assert.equal(playing(state), "Caro");
    assert.equal(named(state, "Beto").points, 6);
    const beto = named(state, "Beto").id;
    assert.deepEqual(duelRivals(state).map((rival) => rival.name), ["Ana", "Beto"]);
    const called = run(state, { type: "duel", rivalId: beto });
    assert.equal(called.duel, beto);
    assert.equal(named(called, "Caro").dueled, true);
    assert.deepEqual(duelRivals(called), [], "one at a time, one per night");
    assert.equal(run(called, { type: "duel", rivalId: named(called, "Ana").id }), called);

    const won = answer(called, true);
    assert.equal(won.last?.duel, beto);
    assert.equal(named(won, "Caro").points, GRUPO_DUEL_POINTS);
    assert.equal(named(won, "Beto").points, 6 - GRUPO_DUEL_POINTS);
    assert.equal(won.turnPoints, 1, "the pot goes on as always");
    assert.deepEqual(won.scores?.slice(-2).map((score) => score.how), ["reto", "reto"]);
    const undone = run(won, { type: "undo" });
    assert.equal(undone.duel, beto, "the question is still a «Reto»");
    assert.equal(named(undone, "Beto").points, 6);

    const lost = answer(called, false);
    assert.equal(named(lost, "Caro").points, 0, "nothing to take from someone at zero");
    assert.equal(named(lost, "Beto").points, 6 + GRUPO_DUEL_POINTS);
    const after = run(lost, { type: "next" });
    assert.equal(after.duel, null);
    assert.equal(named(after, "Caro").dueled, true);
  });

  it("«Reto» against oneself, a stranger or outside a question does nothing", () => {
    const asking = up(start());
    assert.equal(run(asking, { type: "duel", rivalId: named(asking, "Ana").id }), asking);
    assert.equal(run(asking, { type: "duel", rivalId: "nadie" }), asking);
    const intro = start();
    assert.equal(run(intro, { type: "duel", rivalId: named(intro, "Beto").id }), intro);
    assert.equal(run(intro, { type: "swap" }), intro);
    assert.deepEqual(duelRivals(up(start(["Ana"]))), [], "nobody to challenge alone");
  });

  it("«Reto» in «Equipos» is against the other team, and a timeout loses it", () => {
    const asking = up(start(["Ana", "Beto", "Caro", "Dani"], "equipos"));
    assert.deepEqual(duelRivals(asking), [{ id: "azul", name: "Azul" }]);
    const called = run(asking, { type: "duel", rivalId: "lo-que-sea" });
    assert.equal(called.duel, "azul");
    const timed = run(called, { type: "timeout" });
    assert.deepEqual(timed.teams.map((team) => [team.id, team.points]), [["naranja", 0], ["azul", GRUPO_DUEL_POINTS]]);
    assert.equal(timed.scores?.at(-1)?.how, "reto");
  });

  it("a partida saved before them has no wildcards", () => {
    const saved = before(up(start()));
    assert.equal(canSwap(saved), false);
    assert.deepEqual(duelRivals(saved), []);
    assert.equal(run(saved, { type: "swap" }), saved);
  });
});

describe("grupo v2/función final", () => {
  /** The first category played so that Ana has 1, Beto 3 and Caro a pot of 1 on the table when it ends. */
  const toFinal = () => {
    let state = up(start());
    state = bank(state); // Ana 1
    state = bank(hit(up(state))); // Beto 3
    for (let turn = 0; turn < 6; turn += 1) state = miss(up(state)); // Caro, Ana, Beto, Caro, Ana, Beto
    assert.equal(state.step, GRUPO_STEPS_PER_CATEGORY - 1);
    assert.equal(playing(state), "Caro");
    return run(answer(state, true), { type: "next" });
  };

  it("the last category is the final, and only when the night has more than one", () => {
    const first = start();
    assert.equal(isFinal(first), false);
    assert.equal(isFinal(toFinal()), true);
    const single = startPartida({ id: "una", setup: { names: ["Ana", "Beto"], categories: ["duracion"], length: "corta", fame: "todos", mode: "bote" }, decks: { duracion: far("d") } });
    assert.equal(isFinal(single), false);
    const saved = before(toFinal());
    assert.equal(isFinal(saved), false, "a partida saved before has none");
  });

  it("it banks the pot in play and starts with whoever is last, then up the standings", () => {
    let state = toFinal();
    assert.equal(state.phase, "intro");
    assert.equal(named(state, "Caro").points, 1, "her pot was banked");
    assert.deepEqual(state.recap, { playerId: named(state, "Caro").id, kind: "banked", points: 1 });
    assert.deepEqual(state.order?.map((id) => state.players.find((player) => player.id === id)!.name), ["Ana", "Caro", "Beto"]);
    assert.equal(playing(state), "Ana");
    state = up(state);
    assert.equal(nextWorth(state), 2, "everything is worth double");
    state = hit(state);
    assert.equal(nextWorth(state), isGolden(state) ? 8 : 4);
    state = run(state, { type: "finish" });
    assert.equal(named(state, "Ana").points, 3);
  });

  it("turns pass from last place to first, and a rebound follows the same order", () => {
    let state = up(toFinal());
    state = up(bank(state));
    assert.equal(playing(state), "Caro");
    state = up(miss(hit(state)));
    assert.equal(playing(state), "Beto");
    assert.ok(state.steal >= 2, "Caro's doubled pot");
    state = run(answer(state, false), { type: "next" });
    assert.equal(playing(state), "Beto", "his own turn");
    state = up(miss(state));
    assert.equal(playing(state), "Ana");
  });

  it("someone who joins during the final plays after everyone", () => {
    let state = run(up(toFinal()), { type: "add-player", name: "Dani" });
    assert.equal(state.order?.length, 4);
    state = up(miss(state));
    state = up(miss(state));
    state = up(miss(state));
    assert.equal(playing(state), "Dani");
  });

  it("«Equipos»: the team behind starts the final", () => {
    let state = up(start(["Ana", "Beto", "Caro", "Dani"], "equipos"));
    state = up(bank(state)); // Naranja 1
    while (state.step < GRUPO_STEPS_PER_CATEGORY - 1) state = up(run(answer(state, false), { type: "next" }));
    // Whoever plays the last question of the category, Azul (0) starts the final.
    state = run(answer(state, false), { type: "next" });
    assert.equal(isFinal(state), true);
    assert.equal(state.phase, "intro");
    assert.equal(state.players[state.turn]!.team, "azul");
    assert.equal(nextWorth(up(state)), 2);
  });

  it("the partida ends on its own after the final", () => {
    let state = up(toFinal());
    for (let play = 0; play < 40 && state.phase !== "end"; play += 1) state = up(miss(state));
    assert.equal(state.phase, "end");
  });
});
