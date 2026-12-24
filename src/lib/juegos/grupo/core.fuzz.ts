import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  currentCategory,
  currentPair,
  GRUPO_CATEGORIES,
  GRUPO_CATEGORY_IDS,
  GRUPO_DUEL_POINTS,
  GRUPO_MODES,
  GRUPO_PHOTO_BONUS,
  GRUPO_STEPS_PER_CATEGORY,
  grupoReducer,
  isFinal,
  isGolden,
  isPhotoFinish,
  parseStoredPartida,
  playsForPot,
  scoreHolders,
  startPartida,
  teamMembers,
  type GrupoAction,
  type GrupoCategoryId,
  type GrupoDecks,
  type GrupoFilm,
  type GrupoLength,
  type GrupoMode,
  type GrupoState,
} from "@/lib/juegos/grupo/core";

/**
 * Random play (FIL-I71): thousands of partidas in every mode, with every action the host can send
 * (gear included, in or out of phase), checking after each one what must always hold. A failure
 * prints the seed and the actions so it can be replayed. Each mode has its own test file
 * (`core.fuzz.<mode>.test.ts`), so the three run at the same time.
 */

const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const film = (id: string, value: number): GrupoFilm => ({ id, name: id, year: 2000, posterPath: null, posterAmbient: null, value });

/** Decks of random length (some too short for a full stint), values never tied on a pair. */
const randomDecks = (rand: () => number, categories: readonly GrupoCategoryId[]): GrupoDecks =>
  Object.fromEntries(
    categories.map((category) => {
      const count = 2 + Math.floor(rand() * 30);
      let last = -1;
      const deck = Array.from({ length: count }, (_, index) => {
        let value = Math.floor(rand() * 1000);
        if (value === last) value += 1;
        last = value;
        return film(`${category}-${index}`, value);
      });
      return [category, deck];
    }),
  );

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
};

const NAMES = ["Ana", "Beto", "Caro", "Dani", "Eli", "Fer", "Gaby", "Hugo", "Isa", "Juan"];

const totalPoints = (state: GrupoState) =>
  state.players.reduce((sum, player) => sum + player.points, 0) + state.teams.reduce((sum, team) => sum + team.points, 0);

/** The state without what undo leaves alone (the snapshot itself, the sound switch, the decks). */
const coreFields = (state: GrupoState) => ({ ...state, undo: undefined, sound: undefined, decks: undefined });

/** What must hold after every action. */
const checkInvariants = (state: GrupoState, mode: GrupoMode) => {
  assert.ok(["intro", "turn", "ask", "reveal", "end"].includes(state.phase), `phase ${state.phase}`);
  assert.equal(state.mode, mode);
  assert.ok(state.players.length >= 1, "no players");
  assert.ok(state.turn >= 0 && state.turn < state.players.length, `turn ${state.turn} of ${state.players.length}`);
  assert.ok(state.step >= 0 && state.step < GRUPO_STEPS_PER_CATEGORY, `step ${state.step}`);
  assert.ok(state.categories[state.categoryIndex] != null, "category index");
  assert.ok(state.turnPoints >= 0, "negative pot");
  assert.ok(state.steal >= 0, "negative steal");
  for (const player of state.players) {
    assert.ok(player.points >= 0, `${player.name} negative`);
    assert.ok(player.streak >= 0 && player.best >= player.streak, `${player.name} streak ${player.streak} best ${player.best}`);
  }
  assert.equal(new Set(state.players.map((player) => player.id)).size, state.players.length, "duplicate player id");
  assert.equal(new Set(state.shown).size, state.shown.length, "a film shown twice");

  if (mode === "equipos") {
    assert.equal(state.teams.length, 2);
    for (const team of state.teams) {
      assert.ok(team.points >= 0, `${team.id} negative`);
      assert.ok(teamMembers(state, team.id).length >= 1, `${team.id} empty`);
      if (team.captainId) assert.ok(state.players.some((player) => player.id === team.captainId && player.team === team.id), `${team.id} captain`);
    }
    for (const player of state.players) {
      assert.equal(player.points, 0, "a team player holds points");
      assert.ok(player.team === "naranja" || player.team === "azul", "player without team");
    }
    if (state.phase !== "end") {
      const playing = state.players[state.turn]!;
      const team = state.teams.find((each) => each.id === playing.team)!;
      assert.equal(team.captainId, playing.id, "the one playing is not their team's captain");
    }
  } else {
    assert.equal(state.teams.length, 0, "teams outside «Equipos»");
    if (mode === "clasico") assert.equal(state.steal, 0, "a steal in «Clásico»");
    if (state.players.length === 1) assert.equal(state.steal, 0, "a rebound with nobody to take it");
    for (const player of state.players) assert.equal(player.team, null);
  }
  if (state.phase === "ask" || state.phase === "reveal") {
    const pair = currentPair(state);
    assert.ok(pair, "a question without a pair");
    assert.notEqual(pair[0].value, pair[1].value, "a pair with the same number");
    assert.ok(state.shown.includes(pair[0].id) && state.shown.includes(pair[1].id), "pair on screen not in the films of the night");
  }
  if (state.phase === "ask") assert.equal(state.last, null, "ask with a last answer");
  if (state.phase === "reveal") {
    assert.ok(state.last, "reveal without an answer");
    assert.equal(state.last.playerId, state.players[state.turn]!.id, "reveal of someone else");
    assert.ok(state.undo, "reveal without undo");
  } else {
    assert.equal(state.undo, null, "undo outside reveal");
  }
  if (state.phase === "end") {
    assert.equal(state.turnPoints, 0, "pot left at the end");
    assert.equal(state.steal, 0, "steal left at the end");
  }
  if (state.steal > 0) assert.ok(state.phase !== "end", "steal at the end");
  // The version 2 rules.
  if (state.duel) {
    assert.ok(state.phase === "ask" || state.phase === "reveal", `a «Reto» left in ${state.phase}`);
    assert.equal(state.steal, 0, "a «Reto» on a steal");
    assert.ok(scoreHolders(state).some((holder) => holder.id === state.duel) || state.phase === "ask", "a «Reto» against nobody");
  }
  assert.equal((state.ladder ?? []).reduce((sum, worth) => sum + worth, 0), state.steal > 0 && state.phase !== "reveal" ? 0 : state.turnPoints, "the ladder does not add up to the pot");
  if (state.order?.length) assert.ok(isFinal(state) || state.phase === "end", "a final order outside the final");
};

type Step = { action: GrupoAction; weight: number };

const pickAction = (rand: () => number, state: GrupoState, gearRate: number): GrupoAction => {
  const anyPlayer = () => state.players[Math.floor(rand() * state.players.length)]!.id;
  const guess = rand() < 0.5 ? "lower" : "higher";
  const steps: Step[] = [
    { action: { type: "begin" }, weight: 6 },
    { action: { type: "start-turn" }, weight: 6 },
    { action: { type: "answer", guess }, weight: 12 },
    { action: { type: "next" }, weight: 8 },
    { action: { type: "bank" }, weight: 4 },
    { action: { type: "swap" }, weight: 1.5 },
    { action: { type: "duel", rivalId: anyPlayer() }, weight: 1.5 },
    { action: { type: "undo" }, weight: 2 * gearRate },
    { action: { type: "adjust", playerId: anyPlayer(), delta: rand() < 0.5 ? -3 : 3 }, weight: gearRate },
    { action: { type: "give-turn", playerId: anyPlayer() }, weight: gearRate },
    { action: { type: "add-player", name: `Nuevo ${Math.floor(rand() * 1000)}` }, weight: gearRate },
    { action: { type: "remove-player", playerId: anyPlayer() }, weight: gearRate },
    { action: { type: "move-player", playerId: anyPlayer(), by: rand() < 0.5 ? -1 : 1 }, weight: gearRate },
    { action: { type: "skip-category" }, weight: 0.5 * gearRate },
    { action: { type: "restart" }, weight: 0.1 * gearRate },
    { action: { type: "finish" }, weight: 0.05 * gearRate },
    { action: { type: "sound", on: rand() < 0.5 }, weight: 0.2 },
  ];
  const total = steps.reduce((sum, step) => sum + step.weight, 0);
  let at = rand() * total;
  for (const step of steps) {
    at -= step.weight;
    if (at <= 0) return step.action;
  }
  return steps[0]!.action;
};

/** How often each interesting thing happened, to prove the random play reaches it. */
const seen: Record<string, number> = {};
const tally = (key: string) => {
  seen[key] = (seen[key] ?? 0) + 1;
};

const runOne = (seed: number, mode: GrupoMode, gearRate: number, maxActions = 800) => {
  const rand = mulberry32(seed);
  const count = mode === "equipos" ? 2 + Math.floor(rand() * 8) : 1 + Math.floor(rand() * 9);
  const names = NAMES.slice(0, count);
  const categories = GRUPO_CATEGORY_IDS.filter(() => rand() < 0.7);
  if (categories.length === 0) categories.push("imdb");
  const length = (["corta", "normal", "libre"] as GrupoLength[])[Math.floor(rand() * 3)]!;
  let state = startPartida({
    id: `fuzz-${seed}`,
    setup: { names, categories, length, fame: "todos", mode },
    decks: randomDecks(rand, categories),
  });
  const log: GrupoAction[] = [];
  const asked = new Set<string>();
  let ended = false;
  try {
    checkInvariants(state, mode);
    for (let index = 0; index < maxActions; index += 1) {
      const action = pickAction(rand, state, gearRate);
      log.push(action);
      const before = deepFreeze(state);
      const after = grupoReducer(before, action);
      checkInvariants(after, mode);

      // Points only move the way the rules say.
      const gained = totalPoints(after) - totalPoints(before);
      if (action.type === "answer" && after !== before) {
        const last = after.last!;
        const answering = before.players[before.turn]!;
        // A «Reto»: the winner gets its points, the loser gives what they have of them.
        const loser = last.duel ? (last.ok ? last.duel : (answering.team ?? answering.id)) : null;
        const duel = loser ? GRUPO_DUEL_POINTS - Math.min(GRUPO_DUEL_POINTS, scoreHolders(before).find((holder) => holder.id === loser)!.points) : 0;
        const expected = (last.ok ? (last.steal ? last.worth : playsForPot(mode) ? 0 : last.worth) : 0) + duel;
        assert.equal(gained, expected, "points after an answer");
        assert.equal(last.duel ?? null, before.duel ?? null, "the «Reto» of the answer");
        // What an answer is worth.
        const [left, right] = currentPair(before)!;
        const photo = !last.steal && isPhotoFinish(currentCategory(before), left.value, right.value);
        assert.equal(Boolean(last.photo), photo, "foto finish");
        assert.equal(Boolean(last.golden), isGolden(before), "golden");
        if (last.steal) {
          assert.equal(last.worth, before.steal);
          assert.ok(!last.golden && !last.duel, "extras on a steal");
        } else {
          const base = playsForPot(mode) ? answering.streak + 1 : 3;
          assert.equal(last.worth, base * (isFinal(before) ? 2 : 1) * (isGolden(before) ? 2 : 1) + (photo && last.ok ? GRUPO_PHOTO_BONUS : 0), "worth");
        }
        // The pot grows by the worth on a hit.
        if (playsForPot(mode) && !last.steal && last.ok) assert.equal(after.turnPoints, before.turnPoints + last.worth);
      } else if (action.type === "bank" && after !== before) {
        assert.equal(gained, before.turnPoints, "bank pays the pot");
        assert.ok(before.turnPoints > 0);
      } else if (action.type === "undo" && after !== before) {
        assert.deepEqual(coreFields(after), coreFields({ ...before, ...before.undo!, undo: null }), "undo restores the snapshot");
        assert.equal(after.phase, "ask", "undo goes back to the question");
      } else if (action.type === "remove-player" && after !== before) {
        // The points of whoever leaves go with them (a team keeps its own).
        const gone = before.players.find((player) => player.id === action.playerId)!;
        assert.equal(gained, 0 - gone.points, `remove-player: gained ${gained}, gone had ${gone.points}, phase ${before.phase}, players ${JSON.stringify(before.players.map((p) => [p.points, p.team]))} → ${JSON.stringify(after.players.map((p) => [p.points, p.team]))}`);
      } else if (action.type === "swap" && after !== before) {
        const [shown, hidden] = currentPair(after)!;
        const [, swapped] = currentPair(before)!;
        assert.equal(gained, 0, "a «Cambio» moved points");
        assert.equal(shown.id, currentPair(before)![0].id, "a «Cambio» changed the film on show");
        assert.notEqual(hidden.id, swapped.id, "a «Cambio» kept the film");
        assert.ok(!GRUPO_CATEGORIES[currentCategory(after)].isTooClose(shown.value, hidden.value), "a «Cambio» left an unfair pair");
        assert.ok(!Object.values(after.decks).some((deck) => deck?.some((film) => film.id === swapped.id)), "the swapped film can come back");
        assert.equal(after.players[after.turn]!.swapped, true);
        assert.ok(!before.players[before.turn]!.swapped && before.steal === 0, "a second «Cambio», or one on a steal");
      } else if (action.type === "duel" && after !== before) {
        assert.equal(gained, 0, "calling a «Reto» moved points");
        assert.ok(!before.players[before.turn]!.dueled && before.steal === 0 && !before.duel, "a second «Reto», or one on a steal");
        assert.notEqual(after.duel, before.players[before.turn]!.team ?? before.players[before.turn]!.id, "a «Reto» against oneself");
      } else if (action.type === "next" && (after.phase === "end" || (isFinal(after) && !isFinal(before)))) {
        // The partida ending counts as «Me planto», and so does the «función final» beginning.
        assert.equal(gained, playsForPot(mode) && !before.last?.steal && before.last?.ok ? before.turnPoints : 0, "pot paid at the end");
      } else if (action.type === "next" || action.type === "begin" || action.type === "start-turn" || action.type === "move-player" || action.type === "give-turn" || action.type === "add-player" || action.type === "sound") {
        assert.equal(gained, 0, `${action.type} changed the points`);
      } else if (action.type === "finish" || action.type === "skip-category") {
        assert.ok(gained >= 0, `${action.type} took points away`);
      }

      // Undo takes the answer back exactly.
      if (action.type === "answer" && after !== before) {
        const undone = grupoReducer(after, { type: "undo" });
        assert.deepEqual(coreFields(undone), coreFields(before), "undo did not restore the question");
      }

      // A pair is asked at most once per night, restarts included (unless undone).
      if (after.phase === "ask" && before.phase !== "ask" && action.type !== "undo") {
        const [left, right] = currentPair(after)!;
        const key = `${currentCategory(after)}:${left.id}>${right.id}`;
        assert.ok(!asked.has(key), `pair asked twice: ${key}`);
        asked.add(key);
      }

      // The saved partida reads back the same.
      if (index % 25 === 0) assert.deepEqual(parseStoredPartida(JSON.stringify(after)), JSON.parse(JSON.stringify(after)));

      if (after !== before) {
        tally(`${mode}:${action.type}`);
        if (action.type === "answer" && after.last?.steal) tally(`${mode}:steal-${after.last.ok ? "won" : "lost"}`);
        if (action.type === "next" && after.steal > 0 && before.steal === 0) tally(`${mode}:steal-offered`);
        if (action.type === "answer" && after.last?.duel) tally(`${mode}:duel-${after.last.ok ? "won" : "lost"}`);
        if (action.type === "answer" && after.last?.golden && after.last.ok) tally(`${mode}:golden-hit`);
        if (action.type === "answer" && after.last?.photo && after.last.ok) tally(`${mode}:photo-hit`);
        if (action.type === "answer" && isFinal(after) && after.last?.ok) tally(`${mode}:final-hit`);
        if (isFinal(after) && !isFinal(before)) tally(`${mode}:final-entered`);
        if (isFinal(after) && !isFinal(before) && totalPoints(after) > totalPoints(before)) tally(`${mode}:final-banked`);
        if (isFinal(after) && !isFinal(before) && after.steal > 0) tally(`${mode}:final-with-steal`);
        if (action.type === "next" && before.last?.steal && after.phase === "ask" && after.turn === before.turn) tally(`${mode}:plays-on-after-rebound`);
        if (action.type === "next" && after.phase === "end") tally(`${mode}:end-by-play`);
        if (action.type === "next" && after.phase === "intro" && after.turnPoints > 0) tally(`${mode}:pot-across-categories`);
        if (action.type === "next" && after.phase === "intro" && after.steal > 0) tally(`${mode}:steal-across-categories`);
        if (action.type === "give-turn" && before.steal > 0) tally(`${mode}:give-turn-during-steal`);
        if (action.type === "remove-player" && before.steal > 0) tally(`${mode}:remove-during-steal`);
        if (action.type === "skip-category" && before.steal > 0) tally(`${mode}:skip-during-steal`);
        if (action.type === "finish" && before.phase === "reveal") tally(`${mode}:finish-on-reveal`);
      }
      state = after;
      if (state.phase === "end") {
        ended = true;
        if (rand() < 0.5) break;
        state = grupoReducer(state, { type: "restart" });
        log.push({ type: "restart" });
        checkInvariants(state, mode);
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`seed ${seed} mode ${mode} gear ${gearRate}: ${message}\nlast actions: ${JSON.stringify(log.slice(-12))}`);
  }
  return { state, ended };
};

/** Plays it straight (start, answer, next or bank) until the podium. */
const playToEnd = (seed: number, mode: GrupoMode, length: GrupoLength) => {
  const rand = mulberry32(seed);
  let state = startPartida({
    id: `end-${seed}`,
    setup: { names: NAMES.slice(0, 6), categories: [...GRUPO_CATEGORY_IDS], length, fame: "todos", mode },
    decks: randomDecks(() => 0.99 * rand(), GRUPO_CATEGORY_IDS),
  });
  for (let index = 0; index < 5000 && state.phase !== "end"; index += 1) {
    const action: GrupoAction =
      state.phase === "intro"
        ? { type: "begin" }
        : state.phase === "turn"
          ? { type: "start-turn" }
          : state.phase === "ask"
            ? { type: "answer", guess: rand() < 0.5 ? "lower" : "higher" }
            : rand() < 0.3 && state.last?.ok && !state.last.steal && playsForPot(mode)
              ? { type: "bank" }
              : { type: "next" };
    const next = grupoReducer(state, action);
    assert.notEqual(next, state, `stuck in ${state.phase} on ${action.type}`);
    state = next;
    checkInvariants(state, mode);
  }
  return state;
};

/** The random play of one mode. */
export const describeRandomPlay = (mode: GrupoMode) =>
  describe(`grupo/random play · ${mode}`, () => {
    it(`${mode}: 400 partidas with gear actions keep every rule`, () => {
      for (let seed = 1; seed <= 400; seed += 1) runOne(seed * 7919 + GRUPO_MODES.indexOf(mode), mode, 1 + (seed % 3));
    });

    it(`${mode}: 300 partidas without gear reach the podium`, () => {
      let ended = 0;
      for (let seed = 1; seed <= 300; seed += 1) if (runOne(seed * 104729 + GRUPO_MODES.indexOf(mode), mode, 0, 3000).ended) ended += 1;
      assert.ok(ended >= 290, `only ${ended} of 300 ended`);
    });

    for (const length of ["corta", "normal", "libre"] as GrupoLength[]) {
      it(`${mode} · ${length}: straight play always ends, every answer counted`, () => {
        for (let seed = 1; seed <= 40; seed += 1) {
          const end = playToEnd(seed + length.length * 1000, mode, length);
          assert.equal(end.phase, "end");
        }
      });
    }

    it("reaches every rule it means to check", () => {
      const need = [
        "clasico:answer", "clasico:bank", "bote:bank", "equipos:bank", "equipos:steal-offered", "equipos:steal-won", "equipos:steal-lost",
        "bote:pot-across-categories", "equipos:steal-across-categories", "equipos:give-turn-during-steal", "equipos:remove-during-steal",
        "equipos:skip-during-steal", "bote:finish-on-reveal", "equipos:end-by-play", "bote:undo", "equipos:undo", "equipos:remove-player",
        "equipos:add-player", "equipos:restart", "equipos:move-player",
        // The version 2 rules (FIL-I97).
        "bote:steal-offered", "bote:steal-won", "bote:steal-lost", "bote:plays-on-after-rebound", "bote:give-turn-during-steal", "bote:remove-during-steal",
        "bote:swap", "equipos:swap", "clasico:swap", "bote:duel-won", "bote:duel-lost", "equipos:duel-won", "equipos:duel-lost", "clasico:duel-won", "clasico:duel-lost",
        "bote:golden-hit", "clasico:golden-hit", "equipos:golden-hit", "bote:photo-hit", "clasico:photo-hit",
        "bote:final-entered", "equipos:final-entered", "clasico:final-entered", "bote:final-hit", "bote:final-banked", "equipos:final-banked",
      ].filter((key) => key !== "clasico:bank" && key.startsWith(`${mode}:`));
      assert.ok(need.length > 0, `no rules listed for ${mode}`);
      if (process.env.FUZZ_COUNTS) console.log(JSON.stringify(seen));
      for (const key of need) assert.ok((seen[key] ?? 0) > 0, `never reached ${key}`);
      assert.equal(seen["clasico:bank"] ?? 0, 0, "«Me planto» worked in «Clásico»");
      assert.equal(seen["clasico:steal-offered"] ?? 0, 0, "a rebound in «Clásico»");
    });
  });
