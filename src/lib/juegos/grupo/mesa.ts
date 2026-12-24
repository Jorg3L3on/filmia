import {
  currentCategory,
  GRUPO_CATEGORIES,
  GRUPO_DUEL_POINTS,
  GRUPO_PHOTO_BONUS,
  GRUPO_POINTS_PER_HIT,
  GRUPO_TEAM_NAMES,
  hasFinal,
  isGolden,
  multiplierOf,
  playsForPot,
  podium,
  sharedFirstLine,
  teamPodium,
  type GrupoCategoryId,
  type GrupoState,
  type GrupoTeamId,
} from "@/lib/juegos/grupo/core";

/** What the group table says and draws from a partida (FIL-I96). Pure. */

/** Whoever holds points on the scoreboard: a person, or a team in «Equipos». */
export type Butaca = { id: string; name: string; points: number };

export const butacasOf = (state: Pick<GrupoState, "players" | "teams">): Butaca[] =>
  state.teams.length > 0
    ? state.teams.map(({ id, points }) => ({ id, name: GRUPO_TEAM_NAMES[id], points }))
    : state.players.map(({ id, name, points }) => ({ id, name, points }));

/** The scoreboard entry of whoever plays now. */
export const quienSuma = (state: Pick<GrupoState, "players" | "turn">) => {
  const player = state.players[state.turn];
  return player?.team ?? player?.id ?? "";
};

/** Whoever goes first alone; null on a tie or before anyone scores. */
export const primero = (points: ReadonlyMap<string, number>): string | null => {
  const top = Math.max(0, ...points.values());
  const ahead = [...points].filter(([, value]) => value === top);
  return top > 0 && ahead.length === 1 ? ahead[0]![0] : null;
};

/** «Plántate y pasas a Ana»: what stopping now would do on the scoreboard. */
export const tentacion = (state: GrupoState): string => {
  const pot = state.turnPoints;
  const mine = quienSuma(state);
  const all = butacasOf(state);
  const now = all.find((each) => each.id === mine)?.points ?? 0;
  const rivals = all.filter((each) => each.id !== mine);
  const team = state.teams.length > 0;
  const stop = team ? "Plántense" : "Plántate";
  if (rivals.length === 0) return `Plántate y guardas ${pot}`;
  const then = now + pot;
  const top = rivals.reduce((best, each) => (each.points > best.points ? each : best));
  if (now > top.points) return `${stop} y le ${team ? "sacan" : "sacas"} ${then - top.points} a ${top.name}`;
  if (then > top.points) return `${stop} y ${team ? "quedan" : "quedas"} en primer lugar`;
  const passed = rivals.filter((each) => each.points >= now && each.points < then).sort((a, b) => b.points - a.points)[0];
  if (passed) return `${stop} y ${team ? "pasan" : "pasas"} a ${passed.name}`;
  const next = rivals.filter((each) => each.points >= then).sort((a, b) => a.points - b.points)[0]!;
  if (next.points === then) return `${stop} y ${team ? "empatan" : "empatas"} con ${next.name}`;
  return `${team ? "Les" : "Te"} faltan ${next.points - then + 1} para pasar a ${next.name}`;
};

/** A rung of the turn's ladder. `calor`: how far up the turn it is (1…6), for its color. `oro`: a golden question. */
export type Boleto = { value: string; tone: "ganado" | "ahora" | "sigue" | "perdido"; calor?: number; oro?: boolean };

/** How many hits made a pot (1 + 2 + 3…), or null when it is not such a sum. */
const hitsIn = (pot: number) => {
  const hits = Math.round((Math.sqrt(8 * pot + 1) - 1) / 2);
  return (hits * (hits + 1)) / 2 === pot ? hits : null;
};

/** How full the popcorn bucket is for a pot, 0…6: one step per hit it took (1 + 2 + 3…), a little more for doubles. */
export const nivelDe = (pot: number) => (pot <= 0 ? 0 : Math.max(1, Math.min(6, Math.round((Math.sqrt(8 * pot + 1) - 1) / 2))));

/**
 * The turn's ladder: the last four hits with what each was worth, the one at stake and the one after.
 * `saved`: points already flown to the seat.
 */
export const boletosOf = (state: GrupoState, view: { asking: boolean; settled: boolean; saved?: number }): Boleto[] => {
  const last = state.phase === "reveal" ? state.last : null;
  if (state.steal > 0) {
    // The pot as it was dropped: its own ladder when the partida kept it, else the plain steps.
    const dropped = state.recap?.ladder;
    const kept = dropped && dropped.reduce((total, worth) => total + worth, 0) === state.steal ? dropped : null;
    const hits = kept ? kept.length : hitsIn(state.steal);
    const values = (kept ?? (hits == null ? [state.steal] : Array.from({ length: hits }, (_, index) => index + 1))).slice(-4);
    return values.map((value, index) => ({ value: `+${value}`, tone: view.settled && last && !last.ok ? "perdido" : "ganado", calor: Math.min(6, (hits ?? 4) - values.length + index + 1) }));
  }
  const pot = playsForPot(state.mode);
  // While the number climbs nothing here may tell the answer: the ladder is still the one before it.
  const waiting = last != null && !view.settled;
  const before: GrupoState = waiting && state.undo ? { ...state, ...state.undo, undo: null } : state;
  const hits = last && !waiting ? last.streak : (before.players[before.turn]?.streak ?? 0);
  const kept = before.ladder ?? [];
  // A partida saved before the ladder was kept: the plain steps.
  const ladder = kept.length === hits ? kept : Array.from({ length: hits }, (_, index) => (pot ? index + 1 : GRUPO_POINTS_PER_HIT));
  const from = Math.max(0, hits - 4);
  const won = ladder.slice(from).map((worth, index) => ({ worth, calor: Math.min(6, from + index + 1) }));
  if (view.settled && last && !last.ok) return won.map(({ worth, calor }) => ({ value: `+${worth}`, tone: pot ? "perdido" : "ganado", calor }));
  if (view.saved != null) {
    let sum = ladder.slice(0, from).reduce((total, worth) => total + worth, 0);
    return won.flatMap(({ worth, calor }) => {
      const here = sum >= view.saved!;
      sum += worth;
      return here || sum > view.saved! ? [{ value: `+${worth}`, tone: "ganado" as const, calor }] : [];
    });
  }
  // What the next hit is worth, and the one after it: golden questions and the final show on the ladder before they come.
  const ahead = last && !waiting ? 1 : 0;
  const step = (extra: number) => (pot ? hits + 1 + extra : GRUPO_POINTS_PER_HIT) * multiplierOf(before, ahead + extra);
  const rung = (extra: number, tone: "ahora" | "sigue"): Boleto => ({
    value: `+${step(extra)}`,
    tone,
    calor: Math.min(6, hits + 1 + extra),
    ...(isGolden(before, ahead + extra) ? { oro: true } : {}),
  });
  return [...won.map(({ worth, calor }) => ({ value: `+${worth}`, tone: "ganado" as const, calor })), rung(0, "ahora"), ...(view.asking ? [rung(1, "sigue")] : [])];
};

/** «¿Ganó más o menos que Barbie?»: the question under the hidden film's own title. */
export const preguntaCorta = (category: GrupoCategoryId, shownName: string) =>
  GRUPO_CATEGORIES[category].question(shownName, "").replace(/^¿\s*(.)/, (_, first: string) => `¿${first.toLocaleUpperCase("es-MX")}`);

/** Where the climbing number starts: years and ratings live in a narrow band, the rest starts at zero. */
export const pisoDe = (category: GrupoCategoryId, shown: number) => (category === "estreno" ? shown - 40 : category === "imdb" ? Math.max(0, shown - 3) : 0);

// ---------------------------------------------------------------------------
// The night: «Así se ganó»
// ---------------------------------------------------------------------------

export type Linea = { id: string; name: string; final: number; rank: number; steps: { at: number; total: number }[] };
export type Tramo = { category: GrupoCategoryId; from: number; to: number };
export type Noche = { plays: number; tramos: Tramo[]; lineas: Linea[]; historia: string; hito: { at: number; total: number; gain: number } | null };

/** Everyone's score along the partida, best first, and the play that decided it. Null without a history to tell. */
export const nocheOf = (state: GrupoState): Noche | null => {
  const plays = state.plays ?? [];
  const scores = state.scores ?? [];
  if (plays.length === 0 || scores.length === 0) return null;
  const ranked: { id: string; name: string; points: number; rank: number }[] =
    state.teams.length > 0
      ? teamPodium(state).map(({ id, name, points }, _, all) => ({ id, name, points, rank: points === all[0]!.points ? 1 : 2 }))
      : podium(state.players).map(({ id, name, points, rank }) => ({ id, name, points, rank }));

  const tramos: Tramo[] = [];
  plays.forEach((play, index) => {
    const before = plays[index - 1];
    if (before && before.category === play.category && before.round === play.round) tramos.at(-1)!.to = index + 1;
    else tramos.push({ category: play.category, from: index, to: index + 1 });
  });

  const lineas = ranked.map(({ id, name, points, rank }) => ({ id, name, final: points, rank, steps: scores.filter((score) => score.who === id).map(({ at, total }) => ({ at, total })) }));

  const winner = ranked[0]!;
  const second = ranked[1];
  if (second && second.points === winner.points) {
    const best = state.players.find((player) => player.id === winner.id)?.best ?? 0;
    const historia = second.rank !== winner.rank ? `Empate a ${winner.points}: gana la racha más larga, de ${best}.` : state.teams.length > 0 ? `Empate a ${winner.points}.` : sharedFirstLine(best);
    return { plays: plays.length, tramos, lineas, historia, hito: null };
  }

  // The last time the winner went ahead alone, and never let go.
  const points = new Map(ranked.map(({ id }) => [id, 0]));
  let decided: (typeof scores)[number] & { gain: number } | null = null;
  for (const score of scores) {
    if (!points.has(score.who)) continue;
    const gain = score.total - points.get(score.who)!;
    points.set(score.who, score.total);
    if (primero(points) !== winner.id) decided = null;
    else decided ??= { ...score, gain };
  }
  const mine = decided && decided.who === winner.id && decided.gain > 0 && decided.how !== "ajuste" ? decided : null;
  const robo = state.teams.length > 0 ? "robo" : "rebote";
  const how =
    mine?.how === "bote" ? `con un bote de ${mine.gain}` : mine?.how === "robo" ? `con un ${robo} de ${mine.gain}` : mine?.how === "reto" ? "con un reto ganado" : "con un acierto";
  const historia = !second
    ? `${winner.name} terminó con ${winner.points}.`
    : mine
      ? `${winner.name} tomó la punta en la película ${mine.at}, ${how}, y ya no la soltó.`
      : `${winner.name} le sacó ${winner.points - second.points} a ${second.name}.`;
  return { plays: plays.length, tramos, lineas, historia, hito: mine ? { at: mine.at, total: mine.total, gain: mine.gain } : null };
};

export type Premio = { label: string; playerId: string; team: GrupoTeamId | null; value: number; sad?: boolean };

/** Up to four awards: only the ones that happened. */
export const premiosOf = (state: GrupoState): Premio[] => {
  const top = (value: (player: GrupoState["players"][number]) => number) =>
    state.players.reduce<GrupoState["players"][number] | null>((best, player) => (value(player) > (best ? value(best) : 0) ? player : best), null);
  const alone = state.players.length === 1;
  const hits = top((player) => player.hits);
  const pushes = top((player) => player.pushes ?? 0);
  const streak = top((player) => player.best);
  const photos = top((player) => player.photos ?? 0);
  const premios: (Premio | null)[] = [
    state.bestPot && { label: "Bote más grande", playerId: state.bestPot.playerId, team: state.bestPot.team, value: state.bestPot.points },
    state.bestSteal && { label: state.teams.length > 0 ? "Mejor robo" : "Mejor rebote", playerId: state.bestSteal.playerId, team: state.bestSteal.team, value: state.bestSteal.points },
    photos && { label: "Foto finish", playerId: photos.id, team: photos.team, value: photos.photos ?? 0 },
    hits && { label: alone ? "Aciertos" : "Más aciertos", playerId: hits.id, team: hits.team, value: hits.hits },
    state.mode === "clasico" && streak && streak.best >= 2 ? { label: "Racha más larga", playerId: streak.id, team: null, value: streak.best } : null,
    pushes && !alone && state.mode !== "clasico" ? { label: "Siguió más veces", playerId: pushes.id, team: pushes.team, value: pushes.pushes ?? 0 } : null,
    state.worstLoss ? { label: "El bote que más dolió", playerId: state.worstLoss.playerId, team: state.worstLoss.team, value: state.worstLoss.points, sad: true } : null,
  ];
  const real = premios.filter((premio): premio is Premio => premio != null);
  // Four at most: the steal and the photo finish say more than who went on or who hit the most.
  for (const spare of ["Siguió más veces", "Más aciertos", "El bote que más dolió"]) {
    if (real.length <= 4) break;
    real.splice(real.findIndex((premio) => premio.label === spare) >>> 0, 1);
  }
  return real.slice(0, 4);
};

/** The categories still to come in this round. */
export const despues = (state: GrupoState) => state.categories.slice(state.categoryIndex + 1).map((id) => GRUPO_CATEGORIES[id].label);

/** The category's name on the table. */
export const categoriaDe = (state: GrupoState) => GRUPO_CATEGORIES[currentCategory(state)];

/** One rule of «Cómo se juega». */
export type Regla = { key: "bote" | "clasico" | "rebote" | "dorada" | "comodines" | "final"; title: string; text: string };

/** «Cómo se juega», for the partida on the table: five rules at most, only the ones this night has (FIL-I97). */
export const reglasDe = (state: Pick<GrupoState, "rules" | "mode" | "players" | "length" | "categories">): Regla[] => {
  const teams = state.mode === "equipos";
  const alone = state.players.length === 1;
  const reglas: (Regla | null)[] = [
    playsForPot(state.mode)
      ? { key: "bote", title: teams ? "El bote del equipo" : "El bote", text: `Di si la película escondida tiene más o menos. Cada acierto vale uno más: ${teams ? "plántense y lo guardan, o sigan y lo arriesgan" : "plántate y lo guardas, o sigue y lo arriesgas"}.` }
      : { key: "clasico", title: "Más o menos", text: `Di si la película escondida tiene más o menos. Cada acierto vale ${GRUPO_POINTS_PER_HIT}${alone ? "" : "; si fallas, pasa el turno"}.` },
    teams
      ? { key: "rebote", title: "El robo", text: "Si fallan con bote, el otro equipo puede robárselo con una sola respuesta." }
      : playsForPot(state.mode) && !alone
        ? { key: "rebote", title: "El rebote", text: "Si fallas con bote, rebota a quien sigue: una sola respuesta para llevárselo. Si falla, se quema." }
        : null,
    { key: "dorada", title: "Dorada y foto finish", text: `La película dorada vale doble. Acertar cuando los números casi empatan es foto finish: +${GRUPO_PHOTO_BONUS}.` },
    {
      key: "comodines",
      title: alone ? "Tu comodín" : "Dos comodines",
      text: alone
        ? "Una vez por partida puedes pedir un Cambio: otra película escondida."
        : `Una vez por partida: Cambio te da otra película y Reto apuesta ${GRUPO_DUEL_POINTS} puntos contra ${teams ? "el otro equipo" : "quien elijas"}.`,
    },
    hasFinal(state) ? { key: "final", title: "La función final", text: `La última categoría vale doble${alone ? "" : teams ? " y empieza el equipo que va abajo" : " y empieza quien va en último lugar"}.` } : null,
  ];
  return reglas.filter((regla) => regla != null);
};
