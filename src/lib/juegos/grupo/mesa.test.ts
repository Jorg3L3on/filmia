import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { leerCaida, planCaida, valorCaida } from "@/lib/juegos/caida";
import {
  currentPair,
  GRUPO_CRITTERS,
  grupoReducer,
  isGolden,
  isPhotoFinish,
  parseStoredPartida,
  settleCritters,
  startPartida,
  type GrupoAction,
  type GrupoFilm,
  type GrupoMode,
  type GrupoState,
} from "@/lib/juegos/grupo/core";
import { boletosOf, nivelDe, nocheOf, preguntaCorta, premiosOf, reglasDe, tentacion } from "@/lib/juegos/grupo/mesa";

const film = (id: string, value: number): GrupoFilm => ({ id, name: id, year: 2000, posterPath: null, posterAmbient: null, value });
const deck = (prefix: string) => Array.from({ length: 41 }, (_, index) => film(`${prefix}${index}`, 100 + ((index * 37) % 50)));
/** A partida with the first rule set (as one saved before FIL-I97): no rebound, golden film or «foto finish» moves these numbers. */
const start = (names: string[], mode: GrupoMode = "bote"): GrupoState => {
  const plain: GrupoState = startV2(names, mode);
  delete plain.rules;
  return plain;
};
const startV2 = (names: string[], mode: GrupoMode = "bote", id = "p") =>
  startPartida({
    id,
    setup: { names, categories: ["duracion", "taquilla"], length: "corta", fame: "todos", mode, critters: names.map((_, index) => index + 3) },
    decks: { duracion: deck("d"), taquilla: deck("t") },
  });
const run = (state: GrupoState, ...actions: GrupoAction[]) => actions.reduce(grupoReducer, state);
const up = (state: GrupoState) => (state.phase === "intro" ? run(state, { type: "begin" }) : state.phase === "turn" ? run(state, { type: "start-turn" }) : state);
const answer = (state: GrupoState, ok: boolean) => {
  const asking = up(state);
  const [left, right] = currentPair(asking)!;
  const truth = right.value > left.value ? "higher" : "lower";
  return run(asking, { type: "answer", guess: ok ? truth : truth === "higher" ? "lower" : "higher" });
};
/** `hits` hits in a row, then «Me planto». */
const bank = (state: GrupoState, hits: number) => {
  let next = state;
  for (let hit = 1; hit <= hits; hit += 1) {
    next = answer(next, true);
    if (hit < hits) next = run(next, { type: "next" });
  }
  return run(next, { type: "bank" });
};
const miss = (state: GrupoState) => run(answer(state, false), { type: "next" });

describe("juegos/caida", () => {
  it("lands on the hidden number and slows down when the two are close", () => {
    const close = planCaida(1000, 1006);
    const far = planCaida(1000, 300);
    assert.ok(close.total > far.total + 1000);
    for (const plan of [close, far, planCaida(0, 4), planCaida(3, 0), planCaida(1994, 1940, 1954)])
      assert.ok(Math.abs(valorCaida(plan, leerCaida(plan, plan.total).r) - plan.hidden) < 1e-6);
  });
  it("never crosses the line before the drop", () => {
    const plan = planCaida(500, 2000);
    const before = plan.ms[0] + plan.ms[1] + plan.ms[2] - 1;
    for (let t = 0; t <= before; t += 50) assert.ok(leerCaida(plan, t).r < 1);
    assert.equal(leerCaida(plan, before).fase, "calla");
  });
});

describe("grupo/monstruitos", () => {
  it("keeps the chosen ones and gives free ones to the rest", () => {
    assert.deepEqual(settleCritters(4, [5, "x", 0]), [5, 1, 0, 2]);
    assert.equal(new Set(settleCritters(24, undefined)).size, 24);
    assert.deepEqual(settleCritters(1, [GRUPO_CRITTERS]), [0]);
  });
  it("whoever joins gets a free one and can change it", () => {
    let state = run(start(["Ana", "Beto"]), { type: "add-player", name: "Caro" });
    assert.deepEqual(state.players.map((player) => player.critter), [3, 4, 0]);
    assert.deepEqual(state.players.map((player) => player.seat), [0, 1, 2]);
    state = run(state, { type: "set-critter", playerId: state.players[2]!.id, critter: 9 }, { type: "set-critter", playerId: state.players[2]!.id, critter: 99 });
    assert.equal(state.players[2]!.critter, 9);
  });
});

describe("grupo/historia", () => {
  it("writes down every score with its play, and undo takes it back", () => {
    let state = bank(start(["Ana", "Beto"]), 3);
    const ana = state.players[0]!.id;
    assert.deepEqual(state.scores, [{ at: 3, who: ana, total: 6, how: "bote" }]);
    assert.equal(state.plays!.length, 3);
    state = answer(state, true);
    assert.equal(state.plays!.length, 4);
    state = run(state, { type: "undo" });
    assert.equal(state.plays!.length, 3);
    assert.equal(state.scores!.length, 1);
    state = run(state, { type: "restart" });
    assert.deepEqual([state.plays, state.scores, state.worstLoss], [[], [], null]);
  });
  it("«Clásico»: undo takes back the points of a hit", () => {
    const hit = answer(start(["Ana", "Beto"], "clasico"), true);
    assert.equal(hit.scores!.length, 1);
    assert.equal(hit.scores![0]!.how, "acierto");
    assert.deepEqual(run(hit, { type: "undo" }).scores, []);
  });
  it("tells who took the lead for good", () => {
    const state = bank(bank(bank(start(["Ana", "Beto"]), 2), 3), 3);
    const noche = nocheOf(state)!;
    assert.equal(noche.historia, "Ana tomó la punta en la película 8, con un bote de 6, y ya no la soltó.");
    assert.deepEqual(noche.hito, { at: 8, total: 9, gain: 6 });
    assert.deepEqual(noche.lineas.map((line) => [line.name, line.final]), [["Ana", 9], ["Beto", 6]]);
  });
  it("a tie names no winner and a night without scores tells nothing", () => {
    assert.match(nocheOf(bank(bank(start(["Ana", "Beto"]), 2), 2))!.historia, /comparten el primer lugar/);
    assert.equal(nocheOf(start(["Ana", "Beto"])), null);
  });
  it("gives the biggest loss and who went on the most", () => {
    let state = answer(start(["Ana", "Beto"]), true);
    state = run(answer(run(state, { type: "next" }), true), { type: "next" });
    state = bank(miss(state), 1);
    const labels = Object.fromEntries(premiosOf(state).map((premio) => [premio.label, premio.value]));
    assert.deepEqual(labels, { "Bote más grande": 1, "Más aciertos": 2, "Siguió más veces": 2, "El bote que más dolió": 3 });
  });
  it("a partida saved before this still opens and plays", () => {
    const old = JSON.parse(JSON.stringify(answer(start(["Ana", "Beto"]), true))) as GrupoState;
    for (const core of [old, old.undo!]) {
      delete core.plays;
      delete core.scores;
      delete core.worstLoss;
      for (const player of core.players) {
        delete player.critter;
        delete player.seat;
        delete player.pushes;
      }
    }
    const state = run(parseStoredPartida(JSON.stringify(old))!, { type: "bank" }, { type: "add-player", name: "Caro" });
    assert.equal(state.players[0]!.points, 1);
    assert.equal(state.players[2]!.critter, 2);
    assert.equal(nocheOf(state), null);
  });
});

describe("grupo/la mesa", () => {
  it("says what stopping would do", () => {
    const first = answer(start(["Ana", "Beto", "Caro"]), true);
    assert.equal(tentacion(first), "Plántate y quedas en primer lugar");
    const second = answer(bank(start(["Ana", "Beto", "Caro"]), 3), true);
    assert.equal(tentacion(second), "Plántate y pasas a Caro");
    assert.equal(tentacion(answer(start(["Ana"]), true)), "Plántate y guardas 1");
    assert.equal(tentacion(answer(bank(start(["Ana", "Beto"], "equipos"), 3), true)), "Les faltan 6 para pasar a Naranja");
  });
  it("tickets never tell the answer while the number climbs", () => {
    const asking = up(run(answer(start(["Ana", "Beto"]), true), { type: "next" }));
    const hit = boletosOf(answer(asking, true), { asking: false, settled: false });
    const no = boletosOf(answer(asking, false), { asking: false, settled: false });
    assert.deepEqual(hit, no);
    assert.deepEqual(boletosOf(asking, { asking: true, settled: false }).map((each) => each.value), ["+1", "+2", "+3"]);
    assert.deepEqual(boletosOf(answer(asking, false), { asking: false, settled: true }), [{ value: "+1", tone: "perdido", calor: 1 }]);
  });
  it("a steal shows the pot's own tickets", () => {
    const state = run(answer(run(answer(start(["Ana", "Beto"], "equipos"), true), { type: "next" }), false), { type: "next" });
    assert.equal(state.steal, 1);
    assert.deepEqual(boletosOf(state, { asking: true, settled: false }), [{ value: "+1", tone: "ganado", calor: 1 }]);
  });
  it("the ladder shows what each hit was really worth, and a golden one before it comes (FIL-I97)", () => {
    // A partida whose third question is golden and whose first two are not.
    let state: GrupoState | null = null;
    for (let index = 0; index < 400 && !state; index += 1) {
      const candidate = up(startV2(["Ana", "Beto"], "bote", `oro-${index}`));
      if (!isGolden(candidate, 1) && isGolden(candidate, 2)) state = candidate;
    }
    assert.ok(state);
    const far = (each: GrupoState) => {
      const [left, right] = currentPair(each)!;
      return !isPhotoFinish("duracion", left.value, right.value);
    };
    assert.ok(far(state));
    const first = answer(state, true);
    assert.deepEqual(boletosOf(first, { asking: false, settled: true }), [
      { value: "+1", tone: "ganado", calor: 1 },
      { value: "+2", tone: "ahora", calor: 2 },
    ]);
    const asking = run(first, { type: "next" });
    assert.deepEqual(boletosOf(asking, { asking: true, settled: false }), [
      { value: "+1", tone: "ganado", calor: 1 },
      { value: "+2", tone: "ahora", calor: 2 },
      { value: "+6", tone: "sigue", calor: 3, oro: true },
    ]);
    const golden = run(answer(asking, true), { type: "next" });
    assert.deepEqual(boletosOf(golden, { asking: true, settled: false }).slice(-2).map((each) => [each.value, each.oro ?? false]), [["+6", true], ["+4", isGolden(golden, 1)]].map(([value, oro], index) => (index === 1 && oro ? ["+8", true] : [value, oro])));
    assert.equal(nivelDe(0), 0);
    assert.deepEqual([1, 3, 6, 10, 21, 200].map(nivelDe), [1, 2, 3, 4, 6, 6]);
  });
  it("the awards of the night name a rebound and a photo finish (FIL-I97)", () => {
    const state = startV2(["Ana", "Beto"], "bote");
    const night: GrupoState = {
      ...state,
      players: state.players.map((player, index) => ({ ...player, hits: 3 + index, pushes: 2, photos: index })),
      bestPot: { playerId: state.players[0]!.id, team: null, points: 6 },
      bestSteal: { playerId: state.players[1]!.id, team: null, points: 4 },
      worstLoss: { playerId: state.players[0]!.id, team: null, points: 4 },
    };
    assert.deepEqual(premiosOf(night).map((premio) => premio.label), ["Bote más grande", "Mejor rebote", "Foto finish", "El bote que más dolió"]);
    assert.deepEqual(premiosOf({ ...night, teams: [{ id: "naranja", points: 0, captainId: null }, { id: "azul", points: 0, captainId: null }] })[1]!.label, "Mejor robo");
  });
  it("«Cómo se juega» only tells the rules this night has (FIL-I97)", () => {
    const keys = (state: GrupoState) => reglasDe(state).map((regla) => regla.key);
    const pot = startV2(["Ana", "Beto"], "bote");
    assert.deepEqual(keys(pot), ["bote", "rebote", "dorada", "comodines", "final"]);
    // One category in one round: no «función final».
    assert.deepEqual(keys({ ...pot, categories: ["duracion"] }), ["bote", "rebote", "dorada", "comodines"]);
    assert.deepEqual(keys(startV2(["Ana", "Beto"], "clasico")), ["clasico", "dorada", "comodines", "final"]);
    const alone = startV2(["Ana"], "bote");
    assert.deepEqual(keys(alone), ["bote", "dorada", "comodines", "final"]);
    assert.match(reglasDe(alone)[2]!.text, /Cambio/);
    assert.doesNotMatch(reglasDe(alone)[2]!.text, /Reto/);
    assert.ok(reglasDe(pot).every((regla) => regla.text.length <= 130));
  });
  it("asks without repeating the hidden title", () => {
    assert.equal(preguntaCorta("taquilla", "Barbie"), "¿Ganó más o menos que Barbie?");
    assert.equal(preguntaCorta("estreno", "Barbie"), "¿Se estrenó antes o después que Barbie?");
  });
});
