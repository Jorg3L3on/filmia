import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bestAnswerer,
  buildChain,
  cleanName,
  distinctOriginal,
  currentCategory,
  currentPair,
  dealDecks,
  estimateMinutes,
  formatMinutes,
  GRUPO_DEFAULT_CATEGORY_IDS,
  filmsOfTheNight,
  filmsPerCategory,
  formatBoxOffice,
  formatNominations,
  formatOscars,
  formatRuntime,
  GRUPO_CATEGORIES,
  GRUPO_CATEGORY_IDS,
  GRUPO_STEPS_PER_CATEGORY,
  grupoReducer,
  lastYearWithCeremony,
  nextWorth,
  oscarsWon,
  parseMemory,
  parseStoredPartida,
  rememberShown,
  settleMemory,
  podium,
  sharedFirstLine,
  splitNames,
  GRUPO_TIMER_DEFAULT,
  settleTimer,
  startPartida,
  matesLine,
  teamMembers,
  teamPodium,
  type GrupoAction,
  type GrupoCandidate,
  type GrupoDecks,
  type GrupoFilm,
  type GrupoMemory,
  type GrupoMode,
  type GrupoState,
  type GrupoCategoryId,
  type GrupoTeamId,
  visibleYear,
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
  budgetUsd: index % 11 === 0 ? 0 : (index % 40) * 7_000_000 + 3_000_000,
  nominations: index % 4 === 0 ? 0 : index % 13,
  awards: index % 5 === 0 ? `Won ${(index % 7) + 1} Oscars. 3 wins & 4 nominations total` : index % 3 === 0 ? "Nominated for 2 Oscars." : "N/A",
}));

/** A tiny deck with known numbers: 10, 20, 15, 30, 5, … (alternating up and down). */
const film = (id: string, value: number): GrupoFilm => ({ id, name: id, year: 2000, posterPath: `/${id}.jpg`, posterAmbient: null, value });
const chain = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => film(`${prefix}${index}`, index % 2 === 0 ? 100 + index : 10 + index));

const decks = (count = 41): GrupoDecks => Object.fromEntries(GRUPO_CATEGORY_IDS.map((category) => [category, chain(category, count)]));

/** The four categories the partida tests were written for; adding a category must not move their counts. */
const FOUR_CATEGORIES: GrupoCategoryId[] = ["taquilla", "duracion", "oscares", "imdb"];

const start = (
  names = ["Ana", "Beto", "Caro"],
  length: "corta" | "normal" | "libre" = "corta",
  count = 41,
  mode: GrupoMode = "clasico",
  teams?: GrupoTeamId[],
) => startPartida({ id: "p1", setup: { names, categories: FOUR_CATEGORIES, length, fame: "todos", mode, teams }, decks: decks(count) });

const run = (state: GrupoState, ...actions: GrupoAction[]) => actions.reduce(grupoReducer, state);

/** The right answer on screen. */
const truth = (state: GrupoState) => {
  const [left, right] = currentPair(state)!;
  return right.value > left.value ? "higher" : "lower";
};
const wrong = (state: GrupoState) => (truth(state) === "higher" ? "lower" : "higher");
/** Past «Le toca a…» to the next question. */
const onward = (state: GrupoState) => (state.phase === "turn" ? run(state, { type: "start-turn" }) : state);
const hit = (state: GrupoState) => onward(run(state, { type: "answer", guess: truth(state) }, { type: "next" }));
const miss = (state: GrupoState) => onward(run(state, { type: "answer", guess: wrong(state) }, { type: "next" }));
const answer = (state: GrupoState, ok: boolean) => run(state, { type: "answer", guess: ok ? truth(state) : wrong(state) });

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

  it("presupuesto: unknown or tiny budgets never play, and the question reads naturally (FIL-I72-2)", () => {
    const { presupuesto } = GRUPO_CATEGORIES;
    const withBudget = (budgetUsd: number | null) => ({ ...pool[1]!, budgetUsd });
    assert.equal(presupuesto.valueOf(withBudget(null)), null);
    assert.equal(presupuesto.valueOf(withBudget(0)), null);
    assert.equal(presupuesto.valueOf(withBudget(120_000)), null);
    assert.equal(presupuesto.valueOf(withBudget(160_000_000)), 160_000_000);
    assert.equal(presupuesto.question("Matrix", "Inception"), "¿Inception costó más o menos que Matrix?");
    assert.equal(presupuesto.difference(63_000_000, 160_000_000), "$97 M más");
    assert.ok(presupuesto.isTooClose(100_000_000, 105_000_000));
    assert.ok(!presupuesto.isTooClose(100_000_000, 150_000_000));
    assert.ok(presupuesto.isTooFar(10_000_000, 80_000_000));
  });

  it("phrases the revealed difference", () => {
    assert.equal(GRUPO_CATEGORIES.taquilla.difference(976_000_000, 1_446_000_000), "$470 M más");
    assert.equal(GRUPO_CATEGORIES.duracion.difference(151, 139), "12 min menos");
    assert.equal(GRUPO_CATEGORIES.oscares.difference(0, 1), "1 Óscar más");
    assert.equal(GRUPO_CATEGORIES.imdb.difference(8.2, 6.8), "1.4 peor");
  });

  it("estreno: phrases the difference in years", () => {
    const { estreno } = GRUPO_CATEGORIES;
    assert.equal(estreno.difference(2010, 1998), "12 años antes");
    assert.equal(estreno.difference(1998, 1999), "1 año después");
    assert.equal(estreno.format(1994), "1994");
    assert.equal(estreno.question("Alien", "Her"), "¿Her se estrenó antes o después que Alien?");
    assert.equal([estreno.lower, estreno.higher].join("/"), "Antes/Después");
  });

  it("estreno: same year is too close, more than 40 years apart too far; years come from Catalog.year", () => {
    const { estreno } = GRUPO_CATEGORIES;
    assert.ok(estreno.isTooClose(2001, 2001));
    assert.ok(!estreno.isTooClose(2001, 2002));
    assert.ok(estreno.isTooFar(1950, 1991));
    assert.ok(!estreno.isTooFar(1950, 1990));
    assert.equal(estreno.valueOf({ ...pool[0]!, year: 1994 }), 1994);
    assert.equal(estreno.valueOf({ ...pool[0]!, year: null }), null);
    assert.equal(estreno.valueOf({ ...pool[0]!, year: 1800 }), null);
  });

  it("estreno: the hidden card never shows the year before the reveal", () => {
    assert.equal(visibleYear("estreno", 1994, false), null);
    assert.equal(visibleYear("estreno", 1994, true), 1994);
    assert.equal(visibleYear("taquilla", 1994, false), 1994);
    assert.equal(visibleYear("imdb", null, true), null);
  });

  it("the box-office difference matches the two numbers on screen (FIL-76)", () => {
    const { taquilla } = GRUPO_CATEGORIES;
    // Oblivion vs Bad Boys for Life in prod: shown «$286 M» and «$427 M»; the raw gap rounds to 140.
    const shown = 286_400_000;
    const hidden = 426_500_000;
    assert.equal(taquilla.format(shown), "$286 M");
    assert.equal(taquilla.format(hidden), "$427 M");
    assert.equal(taquilla.difference(shown, hidden), "$141 M más");
    // Across the $10 M line: «$9.6 M» and «$12 M» differ by «$2.4 M».
    assert.equal(taquilla.difference(12_300_000, 9_640_000), "$2.4 M menos");
  });
});

describe("grupo/setup", () => {
  it("cleans names and splits a pasted list without duplicates", () => {
    assert.equal(cleanName("  Ana   María  "), "Ana María");
    assert.deepEqual(splitNames("Ana, Beto;caro\nAna ,  ,Dani", ["CARO"]), ["Ana", "Beto", "Dani"]);
  });

  it("estimates about a minute per answer, none for «Libre»", () => {
    assert.equal(estimateMinutes({ categories: FOUR_CATEGORIES, length: "corta" }), 40);
    assert.equal(estimateMinutes({ categories: [...GRUPO_CATEGORY_IDS], length: "normal" }), 10 * 2 * GRUPO_CATEGORY_IDS.length);
    assert.equal(estimateMinutes({ categories: ["imdb"], length: "corta" }), 10);
    assert.equal(estimateMinutes({ categories: [...GRUPO_CATEGORY_IDS], length: "libre" }), null);
  });
});

describe("grupo/formatMinutes and defaults", () => {
  it("writes long estimates in hours", () => {
    assert.equal(formatMinutes(45), "45 min");
    assert.equal(formatMinutes(60), "1 h");
    assert.equal(formatMinutes(90), "1 h 30 min");
  });
  it("starts on at most four known categories", () => {
    assert.ok(GRUPO_DEFAULT_CATEGORY_IDS.length <= 4);
    for (const id of GRUPO_DEFAULT_CATEGORY_IDS) assert.ok(GRUPO_CATEGORY_IDS.includes(id));
  });
});

describe("grupo/buildChain", () => {
  // Actores (people) has its own tests in actors.test.ts.
  for (const category of GRUPO_CATEGORY_IDS.filter((id) => id !== "actores")) {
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

  // Actores (people) has its own tests in actors.test.ts.
  for (const category of GRUPO_CATEGORY_IDS.filter((id) => id !== "actores")) {
    it(`${category}: a visible film always has a fair value on both sides (FIL-79)`, () => {
      const def = GRUPO_CATEGORIES[category];
      const asOf = new Date("2026-12-09T12:00:00Z");
      const values = pool
        .filter((each) => (each.imdbVotes ?? 0) >= 0 && def.valueOf(each) != null && (def.isFair?.(each, asOf) ?? true))
        .map((each) => def.valueOf(each)!);
      for (const seed of ["a", "b", "c", "d", "e"]) {
        const out = buildChain({ pool, category, seed, length: filmsPerCategory("normal"), minVotes: 0, asOf });
        for (const film of out.slice(0, -1)) {
          assert.ok(
            values.some((value) => value < film.value && !def.isTooClose(value, film.value)),
            `${category} ${film.value} has nothing lower`,
          );
          assert.ok(
            values.some((value) => value > film.value && !def.isTooClose(value, film.value)),
            `${category} ${film.value} has nothing higher`,
          );
        }
      }
    });
  }

  it("Óscares: no visible film has none nor the group's maximum (FIL-79)", () => {
    const asOf = new Date("2026-12-09T12:00:00Z");
    const eligible = pool.filter((each) => GRUPO_CATEGORIES.oscares.valueOf(each) != null && (GRUPO_CATEGORIES.oscares.isFair?.(each, asOf) ?? true));
    const max = Math.max(...eligible.map((each) => GRUPO_CATEGORIES.oscares.valueOf(each)!));
    for (const seed of ["a", "b", "c", "d", "e", "f"]) {
      const out = buildChain({ pool, category: "oscares", seed, length: 40, minVotes: 0, asOf });
      for (const film of out.slice(0, -1)) assert.ok(film.value > 0 && film.value < max, `visible ${film.value} (max ${max})`);
    }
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
    assert.equal(state.phase, "turn", "«Le toca a…» before the next person plays");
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
    // Without the version 2 rules (golden films, a final worth double), so the count is the plain one.
    let state: GrupoState = { ...start(["Ana"], "normal") };
    delete state.rules;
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
  const player = (id: string, name: string, points: number, best: number) => ({ id, name, points, streak: 0, best, hits: 0, team: null });

  it("orders by points, then longest streak; equal on both share the place (FIL-76)", () => {
    const players = [player("a", "Ana", 30, 2), player("b", "Beto", 42, 3), player("c", "Caro", 30, 4), player("d", "Dani", 30, 2)];
    assert.deepEqual(podium(players).map((player) => [player.name, player.rank]), [["Beto", 1], ["Caro", 2], ["Ana", 3], ["Dani", 3]]);
  });

  it("the shared-first line names the streak only when there was one (FIL-78)", () => {
    assert.equal(sharedFirstLine(2), "Mismos puntos y misma racha, de 2: comparten el primer lugar.");
    assert.equal(sharedFirstLine(0), "Mismos puntos: comparten el primer lugar.");
  });

  it("a tie at the top shares the first place; the next place skips (1, 1, 3)", () => {
    const players = [player("a", "Ana", 0, 0), player("b", "Beto", 3, 1), player("c", "Caro", 3, 1), player("d", "Dani", 0, 0)];
    assert.deepEqual(podium(players).map((player) => [player.name, player.rank]), [["Beto", 1], ["Caro", 1], ["Ana", 3], ["Dani", 3]]);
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
    for (const phase of ["ask", "reveal", "turn", "intro", "end"] as const) {
      if (phase === "reveal") state = run(state, { type: "answer", guess: wrong(state) });
      if (phase === "turn") state = run(state, { type: "next" });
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
    assert.equal(parseStoredPartida(JSON.stringify({ ...start(), v: 1 })), null, "a FIL-I70 partida is dropped");
    assert.equal(parseStoredPartida(JSON.stringify({ ...start(), mode: "dudo" })), null);
    assert.equal(parseStoredPartida(JSON.stringify({ ...start(), turn: 9 })), null);
  });
});

describe("grupo/El bote", () => {
  const bote = () => run(start(["Ana", "Beto"], "corta", 41, "bote"), { type: "begin" });

  it("each hit of a turn is worth one more, and nothing counts until «Me planto»", () => {
    let state = bote();
    assert.equal(nextWorth(state), 1);
    state = hit(state);
    assert.equal(state.turnPoints, 1);
    assert.equal(nextWorth(state), 2);
    state = hit(state);
    state = answer(state, true);
    assert.equal(state.last?.worth, 3);
    assert.equal(state.turnPoints, 6);
    assert.equal(state.players[0]!.points, 0, "the pot is not points yet");
    state = run(state, { type: "bank" });
    assert.equal(state.phase, "turn");
    assert.equal(state.players[0]!.points, 6);
    assert.equal(state.turn, 1);
    assert.equal(state.turnPoints, 0);
    assert.deepEqual(state.bestPot, { playerId: state.players[0]!.id, team: null, points: 6 });
    assert.deepEqual(state.recap, { playerId: state.players[0]!.id, kind: "banked", points: 6 });
  });

  it("«Sigo» keeps the same person on the next film", () => {
    let state = answer(bote(), true);
    const [, hidden] = currentPair(state)!;
    state = run(state, { type: "next" });
    assert.equal(state.phase, "ask");
    assert.equal(state.turn, 0);
    assert.equal(currentPair(state)![0].id, hidden.id);
  });

  it("a miss loses the pot and passes the turn", () => {
    let state = hit(hit(bote()));
    state = answer(state, false);
    assert.equal(state.last?.turnPoints, 3, "the pot that was at stake");
    state = run(state, { type: "next" });
    assert.equal(state.players[0]!.points, 0);
    assert.equal(state.turnPoints, 0);
    assert.equal(state.turn, 1);
  });

  it("«Me planto» only after a hit", () => {
    const state = answer(bote(), false);
    assert.equal(run(state, { type: "bank" }), state);
    const classic = answer(run(start(), { type: "begin" }), true);
    assert.equal(run(classic, { type: "bank" }), classic, "«Clásico» has no pot");
  });

  it("a pot still on the table counts when the partida ends", () => {
    const state = run(hit(hit(bote())), { type: "finish" });
    assert.equal(state.phase, "end");
    assert.equal(state.players[0]!.points, 3);
  });

  it("undo puts the pot and the streak back", () => {
    const before = hit(bote());
    const after = run(before, { type: "answer", guess: wrong(before) }, { type: "undo" });
    assert.equal(after.turnPoints, before.turnPoints);
    assert.deepEqual(after.players, before.players);
    assert.equal(after.phase, "ask");
  });
});

describe("grupo/Equipos", () => {
  const names = ["Ana", "Beto", "Caro", "Dani", "Emi", "Fer"];
  const equipos = () => run(start(names, "corta", 41, "equipos"), { type: "begin" });
  const captain = (state: GrupoState) => state.players[state.turn]!.name;
  const points = (state: GrupoState) => Object.fromEntries(state.teams.map((team) => [team.id, team.points]));

  it("deals two mixed teams and the first name captains", () => {
    const state = equipos();
    assert.deepEqual(teamMembers(state, "naranja").map((player) => player.name), ["Ana", "Caro", "Emi"]);
    assert.deepEqual(teamMembers(state, "azul").map((player) => player.name), ["Beto", "Dani", "Fer"]);
    assert.equal(captain(state), "Ana");
  });

  it("names only the captain's teammates, and nothing for a team of one", () => {
    const given = start(["Ana", "Beto", "Caro", "Dani"], "corta", 41, "equipos", ["azul", "naranja", "naranja", "naranja"]);
    assert.equal(matesLine(given, given.players[0]!.id), null);
    const beto = given.players.find((player) => player.name === "Beto")!;
    assert.equal(matesLine(given, beto.id), "con Caro y Dani");
    const three = start(["Ana", "Beto", "Caro", "Dani"], "corta", 41, "equipos", ["azul", "azul", "azul", "naranja"]);
    assert.equal(matesLine(three, three.players[1]!.id), "con Ana y Caro");
    const pair = start(["Ana", "Beto", "Caro"], "corta", 41, "equipos", ["azul", "naranja", "naranja"]);
    assert.equal(matesLine(pair, pair.players[2]!.id), "con Beto");
    const solo = start(["Ana", "Beto"], "corta", 41);
    assert.equal(matesLine(solo, solo.players[0]!.id), null);
  });

  it("keeps the teams it is given, and deals again when one is empty", () => {
    const given = start(["Ana", "Beto", "Caro"], "corta", 41, "equipos", ["azul", "azul", "naranja"]);
    assert.deepEqual(given.players.map((player) => player.team), ["azul", "azul", "naranja"]);
    const lopsided = start(["Ana", "Beto"], "corta", 41, "equipos", ["azul", "azul"]);
    assert.deepEqual(lopsided.players.map((player) => player.team), ["naranja", "azul"]);
    assert.throws(() => start(["Ana"], "corta", 41, "equipos"));
  });

  it("captains rotate inside each team, turn after turn", () => {
    let state = equipos();
    const order: string[] = [];
    for (let turn = 0; turn < 6; turn += 1) {
      order.push(captain(state));
      state = onward(run(answer(state, true), { type: "bank" }));
    }
    assert.deepEqual(order, ["Ana", "Beto", "Caro", "Dani", "Emi", "Fer"]);
  });

  it("banks into the team, never into the person", () => {
    let state = answer(hit(equipos()), true);
    state = run(state, { type: "bank" });
    assert.deepEqual(points(state), { naranja: 3, azul: 0 });
    assert.ok(state.players.every((player) => player.points === 0));
  });

  it("a miss with a pot opens a steal for the other team, on the next film", () => {
    let state = hit(hit(equipos()));
    state = answer(state, false);
    const [, missed] = currentPair(state)!;
    state = run(state, { type: "next" });
    assert.equal(state.phase, "turn");
    assert.equal(state.steal, 3);
    assert.equal(captain(state), "Beto");
    state = run(state, { type: "start-turn" });
    assert.equal(currentPair(state)![0].id, missed.id, "a new film against the revealed one");
    assert.equal(nextWorth(state), 3);
  });

  it("a won steal takes the whole pot, then the same team plays with its next captain", () => {
    let state = onward(run(answer(hit(hit(equipos())), false), { type: "next" }));
    state = answer(state, true);
    assert.equal(state.last?.steal, true);
    assert.deepEqual(points(state), { naranja: 0, azul: 3 });
    assert.equal(state.bestSteal?.points, 3);
    state = run(state, { type: "next" });
    assert.equal(state.recap?.kind, "stolen");
    assert.equal(state.steal, 0);
    assert.equal(state.phase, "turn");
    assert.equal(captain(state), "Dani");
    assert.equal(state.turnPoints, 0);
  });

  it("a lost steal loses the pot; no steal when nothing was at stake", () => {
    let state = onward(run(answer(hit(equipos()), false), { type: "next" }));
    state = run(answer(state, false), { type: "next" });
    assert.deepEqual(points(state), { naranja: 0, azul: 0 });
    assert.equal(state.steal, 0);
    const bare = run(answer(equipos(), false), { type: "next" });
    assert.equal(bare.steal, 0, "a first-answer miss has nothing to steal");
    assert.equal(captain(bare), "Beto");
  });

  it("«Me planto» is not offered on a steal", () => {
    const state = answer(onward(run(answer(hit(equipos()), false), { type: "next" })), true);
    assert.equal(run(state, { type: "bank" }), state);
  });

  it("undo puts a steal and its captain back", () => {
    const stealing = onward(run(answer(hit(hit(equipos())), false), { type: "next" }));
    const undone = run(stealing, { type: "answer", guess: truth(stealing) }, { type: "undo" });
    assert.equal(undone.steal, 3);
    assert.deepEqual(undone.teams, stealing.teams);
    assert.equal(captain(undone), "Beto");
  });

  it("the gear: points go to the team, a team keeps its last person, newcomers join the smaller team", () => {
    let state = run(start(["Ana", "Beto", "Caro"], "corta", 41, "equipos"), { type: "begin" });
    const [ana, beto] = state.players;
    state = run(state, { type: "adjust", playerId: beto!.id, delta: 3 });
    assert.deepEqual(points(state), { naranja: 0, azul: 3 });
    assert.equal(run(state, { type: "remove-player", playerId: beto!.id }), state, "Beto is all of Azul");
    state = run(state, { type: "add-player", name: "Dani" });
    assert.equal(state.players.at(-1)!.team, "azul");
    state = run(state, { type: "remove-player", playerId: ana!.id });
    assert.equal(captain(state), "Caro", "Naranja's next person takes over");
  });

  it("the team podium orders by points and lists the people", () => {
    const state = run(answer(equipos(), true), { type: "bank" });
    const [first, second] = teamPodium(state);
    assert.equal(first!.name, "Naranja");
    assert.equal(first!.points, 1);
    assert.deepEqual(second!.members.map((player) => player.name), ["Beto", "Dani", "Fer"]);
    assert.equal(bestAnswerer(state.players)?.name, "Ana");
  });

  it("a whole partida in teams ends on its own", () => {
    let state = equipos();
    for (let guard = 0; guard < 200 && state.phase !== "end"; guard += 1) {
      if (state.phase === "intro") state = run(state, { type: "begin" });
      else if (state.phase === "turn") state = run(state, { type: "start-turn" });
      else {
        const ok = guard % 3 !== 0;
        state = run(state, { type: "answer", guess: ok ? truth(state) : wrong(state) });
        state = run(state, ok && guard % 2 === 0 && !state.last!.steal ? { type: "bank" } : { type: "next" });
      }
    }
    assert.equal(state.phase, "end");
    assert.ok(state.teams.some((team) => team.points > 0));
    assert.equal(new Set(state.shown).size, state.shown.length);
  });
});

describe("grupo/edge cases (FIL-I71)", () => {
  const names = ["Ana", "Beto", "Caro", "Dani", "Emi", "Fer"];
  const equipos = () => run(start(names, "corta", 41, "equipos"), { type: "begin" });
  const bote = () => run(start(["Ana", "Beto"], "corta", 41, "bote"), { type: "begin" });
  const captain = (state: GrupoState) => state.players[state.turn]!.name;
  const idOf = (state: GrupoState, name: string) => state.players.find((player) => player.name === name)!.id;
  /** Naranja (Ana) builds a pot of 3 and misses: Azul (Beto) is about to steal it. */
  const pendingSteal = () => run(answer(hit(hit(equipos())), false), { type: "next" });

  it("«Terminar» in the middle of a question, then «Reiniciar», never asks that pair again", () => {
    for (const mode of ["clasico", "bote", "equipos"] as const) {
      let state = run(start(names, "corta", 41, mode), { type: "begin" });
      state = hit(state);
      const asked = currentPair(state)!.map((each) => each.id).join(">");
      state = run(state, { type: "finish" }, { type: "restart" }, { type: "begin" });
      assert.notEqual(currentPair(state)!.map((each) => each.id).join(">"), asked, mode);
      // …nor on a reveal.
      state = run(answer(state, true), { type: "finish" }, { type: "restart" }, { type: "begin" });
      assert.equal(new Set(state.shown).size, state.shown.length, mode);
    }
  });

  it("handing a pending steal to a teammate keeps it; to the team that missed cancels it", () => {
    const pending = pendingSteal();
    const teammate = run(pending, { type: "give-turn", playerId: idOf(pending, "Dani") });
    assert.equal(teammate.steal, 3);
    assert.equal(captain(teammate), "Dani");
    const back = run(pending, { type: "give-turn", playerId: idOf(pending, "Caro") });
    assert.equal(back.steal, 0);
    assert.equal(captain(back), "Caro");
    assert.equal(nextWorth(onward(back)), 1, "a normal turn, worth +1");
  });

  it("removing the stealing captain hands the steal to a teammate", () => {
    let state = pendingSteal();
    state = run(state, { type: "remove-player", playerId: idOf(state, "Beto") });
    assert.equal(state.steal, 3);
    assert.equal(state.players[state.turn]!.team, "azul");
    state = answer(onward(state), true);
    assert.deepEqual(Object.fromEntries(state.teams.map((team) => [team.id, team.points])), { naranja: 0, azul: 3 });
  });

  it("a steal pending at the end of a category is played on the next card", () => {
    let state = equipos();
    // Ana hits to the last film of the stint, then misses on it.
    while (state.step < GRUPO_STEPS_PER_CATEGORY - 1) state = hit(state);
    state = run(answer(state, false), { type: "next" });
    assert.equal(state.phase, "intro");
    assert.ok(state.steal > 0);
    assert.equal(state.players[state.turn]!.team, "azul");
    const pot = state.steal;
    state = answer(run(state, { type: "begin" }), true);
    assert.equal(state.last?.steal, true);
    assert.equal(state.teams.find((team) => team.id === "azul")!.points, pot);
  });

  it("«Otra categoría» with a steal pending keeps the steal", () => {
    const state = run(pendingSteal(), { type: "skip-category" });
    assert.equal(state.phase, "intro");
    assert.equal(state.steal, 3);
    assert.equal(captain(state), "Beto");
  });

  it("«El bote»: a pot carries over the category card and «Terminar» pays it", () => {
    let state = bote();
    while (state.step < GRUPO_STEPS_PER_CATEGORY - 1) state = hit(state);
    state = run(answer(state, true), { type: "next" });
    assert.equal(state.phase, "intro");
    assert.equal(state.turnPoints, 55, "1 + 2 + … + 10");
    assert.equal(captain(state), "Ana");
    state = run(state, { type: "finish" });
    assert.equal(state.players[0]!.points, 55);
    assert.deepEqual(state.bestPot, { playerId: state.players[0]!.id, team: null, points: 55 });
  });

  it("«El bote»: «Terminar» right after a miss pays nothing", () => {
    const state = run(answer(hit(bote()), false), { type: "finish" });
    assert.equal(state.players[0]!.points, 0);
  });

  it("«Equipos»: «Terminar» during a steal gives the pot to no one", () => {
    const state = run(pendingSteal(), { type: "finish" });
    assert.deepEqual(state.teams.map((team) => team.points), [0, 0]);
  });

  it("«Clásico» has no pot and no «Me planto»", () => {
    let state = run(start(["Ana", "Beto"]), { type: "begin" });
    state = answer(state, true);
    assert.equal(run(state, { type: "bank" }), state);
    assert.equal(state.players[0]!.points, 3);
  });

  it("one person alone plays «El bote» without a turn screen", () => {
    let state = run(start(["Ana"], "corta", 41, "bote"), { type: "begin" });
    state = run(answer(state, false), { type: "next" });
    assert.equal(state.phase, "ask");
    state = run(answer(state, true), { type: "bank" });
    assert.equal(state.phase, "ask");
    assert.equal(state.players[0]!.points, 1);
  });

  it("two people make two teams of one, and rotation still works", () => {
    let state = run(start(["Ana", "Beto"], "corta", 41, "equipos"), { type: "begin" });
    const order: string[] = [];
    for (let turn = 0; turn < 4; turn += 1) {
      order.push(captain(state));
      state = onward(run(answer(state, true), { type: "bank" }));
    }
    assert.deepEqual(order, ["Ana", "Beto", "Ana", "Beto"]);
  });

  it("24 people: teams of 12, everyone captains once per 12 turns of their team", () => {
    const many = Array.from({ length: 24 }, (_, index) => `P${index + 1}`);
    let state = run(start(many, "libre", 400, "equipos"), { type: "begin" });
    const captains = new Set<string>();
    for (let turn = 0; turn < 24; turn += 1) {
      captains.add(captain(state));
      state = onward(run(answer(state, true), { type: "bank" }));
      if (state.phase === "intro") state = run(state, { type: "begin" });
    }
    assert.equal(captains.size, 24, [...captains].join(" "));
  });

  it("a team whose captain leaves goes on with the next person in the list", () => {
    let state = equipos();
    state = onward(run(answer(state, true), { type: "bank" })); // Beto captains Azul
    state = onward(run(answer(state, true), { type: "bank" })); // Caro captains Naranja
    state = run(state, { type: "remove-player", playerId: idOf(state, "Beto") });
    state = onward(run(answer(state, true), { type: "bank" }));
    assert.equal(captain(state), "Dani");
  });
});

describe("grupo/nominaciones (FIL-I72-1)", () => {
  const cat = GRUPO_CATEGORIES.nominaciones;
  it("writes counts and the revealed gap", () => {
    assert.equal(formatNominations(0), "Ninguna");
    assert.equal(formatNominations(1), "1 nominación");
    assert.equal(formatNominations(13), "13 nominaciones");
    assert.equal(cat.difference(2, 3), "1 nominación más");
    assert.equal(cat.difference(9, 4), "5 nominaciones menos");
  });

  it("reads the filled count and nothing from the awards sentence", () => {
    const base = pool[0]!;
    assert.equal(cat.valueOf({ ...base, nominations: 0 }), 0);
    assert.equal(cat.valueOf({ ...base, nominations: 7 }), 7);
    assert.equal(cat.valueOf({ ...base, nominations: null }), null);
    assert.equal(cat.valueOf({ ...base, nominations: undefined }), null);
  });

  it("pairs: near, far and fair years", () => {
    assert.ok(cat.isTooClose(3, 3));
    assert.ok(!cat.isTooClose(0, 1));
    assert.ok(!cat.isTooClose(3, 4));
    assert.ok(cat.isTooClose(10, 11));
    assert.ok(!cat.isTooClose(10, 12));
    assert.ok(cat.isTooFar(0, 9));
    assert.ok(!cat.isTooFar(0, 8));
    const asOf = new Date("2026-12-09T12:00:00Z");
    assert.equal(cat.isFair?.({ ...pool[0]!, year: 2026 }, asOf), false);
    assert.equal(cat.isFair?.({ ...pool[0]!, year: 2025 }, asOf), true);
  });

  it("builds a chain of fair pairs: no ties, nothing from this year, every value filled", () => {
    const asOf = new Date("2026-12-09T12:00:00Z");
    const recent = pool.map((each, index) => ({ ...each, year: index % 2 === 0 ? 2026 : 2020 }));
    const out = buildChain({ pool: recent, category: "nominaciones", seed: "s", length: 20, minVotes: 0, asOf });
    assert.ok(out.length >= 10);
    const years = new Map(recent.map((each) => [each.id, each.year]));
    assert.ok(out.every((each) => years.get(each.id) === 2020));
    for (let i = 1; i < out.length; i += 1) {
      assert.ok(out[i]!.value !== out[i - 1]!.value, "no tie between neighbours");
    }
  });
});

describe("grupo/fair questions", () => {
  it("Óscares only once the ceremony is past", () => {
    assert.equal(lastYearWithCeremony(new Date("2026-12-09T12:00:00Z")), 2025);
    assert.equal(lastYearWithCeremony(new Date("2027-02-10T12:00:00Z")), 2025);
    assert.equal(lastYearWithCeremony(new Date("2027-04-02T12:00:00Z")), 2026);
    const recent: GrupoCandidate[] = pool.map((each, index) => ({ ...each, year: index % 2 === 0 ? 2026 : 2020 }));
    const out = buildChain({ pool: recent, category: "oscares", seed: "s", length: 40, minVotes: 0, asOf: new Date("2026-12-09T12:00:00Z") });
    const years = new Map(recent.map((each) => [each.id, each.year]));
    assert.ok(out.length > 0 && out.every((each) => years.get(each.id) === 2020));
    const runtime = buildChain({ pool: recent, category: "duracion", seed: "s", length: 40, minVotes: 0, asOf: new Date("2026-12-09T12:00:00Z") });
    assert.ok(runtime.some((each) => years.get(each.id) === 2026), "other categories keep this year's films");
  });

  it("shows the original title only when it reads differently", () => {
    assert.equal(distinctOriginal("El padrino", "The Godfather"), "The Godfather");
    assert.equal(distinctOriginal("Coco", "Coco"), null);
    assert.equal(distinctOriginal("Amélie", "Amelie"), null);
    assert.equal(distinctOriginal("Parásitos", " 기생충 "), "기생충");
    assert.equal(distinctOriginal("Titanic", null), null);
    const named = buildChain({ pool: pool.map((each) => ({ ...each, originalName: each.name.toUpperCase() })), category: "imdb", seed: "s", length: 5, minVotes: 0 });
    assert.ok(named.every((each) => each.originalName === null));
  });
});

describe("tiempo por jugada (FIL-IDEA34)", () => {
  it("una partida nueva usa 10 s y guarda la elección", () => {
    assert.equal(start().timer, GRUPO_TIMER_DEFAULT);
    const chosen = startPartida({ id: "p1", setup: { names: ["Ana"], categories: FOUR_CATEGORIES, length: "corta", fame: "todos", mode: "clasico", timer: 15 }, decks: decks() });
    assert.equal(chosen.timer, 15);
    assert.equal(parseStoredPartida(JSON.stringify(chosen))?.timer, 15);
  });

  it("una partida guardada sin tiempo o con un valor raro juega sin tiempo", () => {
    assert.equal(settleTimer(undefined), 0);
    assert.equal(settleTimer(7), 0);
    const old: Partial<GrupoState> = { ...start() };
    delete old.timer;
    assert.equal(parseStoredPartida(JSON.stringify(old))?.timer, 0);
  });

  it("el engrane cambia el tiempo y ignora valores raros", () => {
    const base = start();
    const changed = grupoReducer(base, { type: "timer", seconds: 5 });
    assert.equal(changed.timer, 5);
    assert.equal(parseStoredPartida(JSON.stringify(changed))?.timer, 5);
    assert.equal(grupoReducer(base, { type: "timer", seconds: 0 }).timer, 0);
    assert.equal(grupoReducer(base, { type: "timer", seconds: 7 }), base);
  });
});

describe("tiempo agotado cuenta como fallo (FIL-I73-3)", () => {
  const timedStart = (mode: GrupoMode = "clasico", names = ["Ana", "Beto", "Caro", "Dani"], timer = 10) =>
    run(
      startPartida({ id: "p1", setup: { names, categories: FOUR_CATEGORIES, length: "corta", fame: "todos", mode, timer: timer as 0 | 5 | 10 | 15 }, decks: decks() }),
      { type: "begin" },
    );

  it("al cero es un fallo: ninguna respuesta, se ve la película y pasa el turno", () => {
    const state = timedStart();
    const out = run(state, { type: "timeout" });
    assert.equal(out.phase, "reveal");
    assert.equal(out.last?.ok, false);
    assert.equal(out.last?.timedOut, true);
    assert.equal(out.last?.guess, null);
    const moved = run(out, { type: "next" });
    assert.equal(moved.players[moved.turn]!.name, "Beto");
  });

  it("con bote en Equipos, el otro equipo puede robarlo", () => {
    const state = run(timedStart("equipos", ["Ana", "Beto", "Caro", "Dani"]), { type: "answer", guess: "higher" });
    const withPot = hit(hit(timedStart("equipos")));
    assert.ok(state);
    assert.equal(withPot.turnPoints, 3);
    const out = run(withPot, { type: "timeout" }, { type: "next" });
    assert.equal(out.steal, 3);
    assert.equal(out.phase, "turn");
    assert.equal(out.players[out.turn]!.team, "azul");
  });

  it("al cero en un robo, el robo falla y el bote se pierde", () => {
    const stealing = onward(run(hit(hit(timedStart("equipos"))), { type: "timeout" }, { type: "next" }));
    assert.equal(stealing.steal, 3);
    const out = run(stealing, { type: "timeout" });
    assert.equal(out.last?.steal, true);
    assert.equal(out.last?.ok, false);
    const done = run(out, { type: "next" });
    assert.equal(done.steal, 0);
    assert.deepEqual(done.teams.map((team) => team.points), [0, 0]);
  });

  it("Deshacer revierte el tiempo agotado: bote, turno y racha vuelven", () => {
    const before = hit(hit(timedStart("equipos")));
    const out = run(before, { type: "timeout" });
    assert.ok(out.undo);
    const undone = run(out, { type: "undo" });
    assert.equal(undone.phase, "ask");
    assert.equal(undone.turnPoints, before.turnPoints);
    assert.deepEqual(undone.players, before.players);
    assert.equal(undone.last, before.last);
    // Y se puede contestar con normalidad.
    assert.equal(run(undone, { type: "answer", guess: truth(undone) }).last?.ok, true);
  });

  it("responder justo al final no cuenta doble, en cualquier orden", () => {
    const state = timedStart();
    const answeredFirst = run(state, { type: "answer", guess: wrong(state) });
    assert.equal(run(answeredFirst, { type: "timeout" }), answeredFirst, "el tiempo llega tarde y se ignora");
    const timedOutFirst = run(state, { type: "timeout" });
    assert.equal(run(timedOutFirst, { type: "answer", guess: truth(state) }), timedOutFirst, "la respuesta llega tarde y se ignora");
    assert.equal(run(timedOutFirst, { type: "timeout" }), timedOutFirst, "dos relojes no cuentan dos fallos");
  });

  it("una respuesta acertada a tiempo no se pierde por un cero tardío", () => {
    const state = timedStart();
    const out = run(state, { type: "answer", guess: truth(state) }, { type: "timeout" });
    assert.equal(out.last?.ok, true);
  });

  it("sin tiempo, el cero no existe", () => {
    const state = timedStart("clasico", ["Ana", "Beto"], 0);
    assert.equal(run(state, { type: "timeout" }), state);
  });

  it("fuera de una pregunta no hace nada", () => {
    const intro = start();
    assert.equal(run(intro, { type: "timeout" }), intro);
  });

  it("una partida guardada tras el cero se reanuda igual, y una guardada en pregunta sigue en pregunta", () => {
    const state = timedStart();
    const asking = parseStoredPartida(JSON.stringify(state))!;
    assert.equal(asking.phase, "ask");
    assert.equal(run(asking, { type: "answer", guess: truth(asking) }).last?.ok, true);
    const revealed = run(state, { type: "timeout" });
    const restored = parseStoredPartida(JSON.stringify(revealed))!;
    assert.deepEqual(restored, revealed);
    assert.equal(restored.last?.timedOut, true);
    assert.equal(run(restored, { type: "undo" }).phase, "ask");
    assert.equal(run(restored, { type: "next" }).phase !== "reveal", true);
  });

  it("una partida guardada antes del tiempo agotado no marca fallos por tiempo", () => {
    const answered = run(timedStart(), { type: "answer", guess: "higher" });
    const old = JSON.parse(JSON.stringify(answered));
    delete old.last.timedOut;
    const restored = parseStoredPartida(JSON.stringify(old))!;
    assert.equal(restored.last?.timedOut ?? false, false);
  });
});

describe("grupo/memory: no repeated films (FIL-101)", () => {
  const asOf = new Date("2026-12-24T12:00:00Z");
  const oscars = [0, 0, 1, 2, 0, 3, 1, 4, 0, 5];
  /** 900 films, a third of them with an Óscar: the size of a real pool. */
  const big: GrupoCandidate[] = Array.from({ length: 900 }, (_, index) => ({
    ...pool[index % pool.length]!,
    id: `b${String(index).padStart(4, "0")}`,
    year: 1970 + (index % 50),
    imdbVotes: 200_000,
    runtimeMinutes: 80 + ((index * 11) % 90),
    revenueUsd: ((index * 7) % 400) * 2_000_000 + 2_000_000,
    budgetUsd: ((index * 13) % 200) * 1_000_000 + 3_000_000,
    awards: oscars[index % 10] ? `Won ${oscars[index % 10]} Oscars.` : "N/A",
  }));
  const categories: GrupoCategoryId[] = ["taquilla", "presupuesto", "duracion", "oscares"];
  const deal = (from: GrupoCandidate[], seed: string, memory?: GrupoMemory, length = filmsPerCategory("normal")) =>
    dealDecks({ categories, poolOf: () => from, seed, length, minVotes: 0, memory, asOf });
  const idsOf = (dealt: GrupoDecks) => Object.values(dealt).flatMap((deck) => deck.map((each) => each.id));

  it("ten partidas in a row: full decks, no film twice in one nor in the five before", () => {
    let memory: GrupoMemory = [];
    for (let night = 0; night < 10; night += 1) {
      const ids = idsOf(deal(big, `n${night}`, memory));
      assert.equal(ids.length, 84);
      assert.equal(new Set(ids).size, 84, `night ${night} repeats inside the partida`);
      const recent = new Set(memory.flatMap((entry) => entry.films));
      assert.deepEqual(ids.filter((id) => recent.has(id)), [], `night ${night} repeats a recent film`);
      memory = rememberShown(memory, { id: `n${night}`, shown: ids });
      assert.ok(memory.length <= 5);
    }
  });

  it("a small pool keeps decks as long as before", () => {
    const small = pool.slice(0, 40);
    let memory: GrupoMemory = [];
    for (let night = 0; night < 12; night += 1) {
      const dealt = deal(small, `s${night}`, memory);
      for (const category of categories) {
        const before = buildChain({ pool: small, category, seed: `s${night}`, length: filmsPerCategory("normal"), minVotes: 0, asOf });
        assert.ok(dealt[category]!.length >= before.length, `${category}: ${dealt[category]!.length} < ${before.length}`);
      }
      memory = rememberShown(memory, { id: `s${night}`, shown: idsOf(dealt) });
    }
  });

  it("without fresh films, the oldest partida's come back first", () => {
    const oldest = big.slice(0, 450).map((each) => each.id);
    const newest = big.slice(450).map((each) => each.id);
    const memory: GrupoMemory = [{ id: "new", films: newest }, { id: "old", films: oldest }];
    const back = new Set(oldest);
    assert.ok(idsOf(deal(big, "x", memory)).every((id) => back.has(id)));
  });

  it("the decks keep the order the group chose", () => {
    const dealt = deal(big, "x");
    assert.deepEqual(Object.keys(dealt).sort(), [...categories].sort());
    assert.deepEqual(deal(big, "x"), dealt);
  });

  it("remembers only what was shown, once per partida, and keeps films taken back", () => {
    assert.deepEqual(rememberShown([], { id: "a", shown: [] }), []);
    const first = rememberShown([], { id: "a", shown: ["1", "2", "3"] });
    assert.deepEqual(rememberShown(first, { id: "a", shown: ["1", "4"] }), [{ id: "a", films: ["1", "2", "3", "4"] }]);
    const six = ["a", "b", "c", "d", "e", "f"].reduce<GrupoMemory>((memory, id) => rememberShown(memory, { id, shown: [id] }), []);
    assert.deepEqual(six.map((entry) => entry.id), ["f", "e", "d", "c", "b"]);
  });

  it("ignores anything malformed", () => {
    for (const raw of [null, "", "{", "7", "{}", '[null,{"id":1},{"id":"a"}]']) assert.deepEqual(parseMemory(raw), []);
    assert.deepEqual(settleMemory([{ id: "a", films: ["1", 2, null, "x".repeat(65)] }]), [{ id: "a", films: ["1"] }]);
  });
});
