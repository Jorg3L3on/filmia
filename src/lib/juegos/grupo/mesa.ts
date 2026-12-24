import {
  currentCategory,
  GRUPO_CATEGORIES,
  GRUPO_POINTS_PER_HIT,
  GRUPO_TEAM_NAMES,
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

export type Boleto = { value: string; tone: "ganado" | "ahora" | "sigue" | "perdido" };

/** How many hits made a pot (1 + 2 + 3…), or null when it is not such a sum. */
const hitsIn = (pot: number) => {
  const hits = Math.round((Math.sqrt(8 * pot + 1) - 1) / 2);
  return (hits * (hits + 1)) / 2 === pot ? hits : null;
};

/** The turn's tickets: the last four won, the one at stake and the one after. `saved`: tickets already flown to the seat. */
export const boletosOf = (state: GrupoState, view: { asking: boolean; settled: boolean; saved?: number }): Boleto[] => {
  const last = state.phase === "reveal" ? state.last : null;
  if (state.steal > 0) {
    const hits = hitsIn(state.steal);
    const values = hits == null ? [state.steal] : Array.from({ length: hits }, (_, index) => index + 1).slice(-4);
    return values.map((value) => ({ value: `+${value}`, tone: view.settled && last && !last.ok ? "perdido" : "ganado" }));
  }
  const pot = playsForPot(state.mode);
  // While the number climbs nothing here may tell the answer: the tickets are still the ones before it.
  const hits = last ? last.streak - (last.ok && !view.settled ? 1 : 0) : (state.players[state.turn]?.streak ?? 0);
  const worth = (hit: number) => `+${pot ? hit : GRUPO_POINTS_PER_HIT}`;
  const first = Math.max(1, hits - 3);
  const won = Array.from({ length: hits - first + 1 }, (_, index) => first + index);
  if (view.settled && last && !last.ok) return pot ? won.map((hit) => ({ value: worth(hit), tone: "perdido" })) : won.map((hit) => ({ value: worth(hit), tone: "ganado" }));
  if (view.saved != null) {
    let before = (hits * (hits + 1)) / 2 - won.reduce((sum, hit) => sum + hit, 0);
    return won.flatMap((hit) => {
      const here = before >= view.saved!;
      before += hit;
      return here || before > view.saved! ? [{ value: worth(hit), tone: "ganado" as const }] : [];
    });
  }
  return [
    ...won.map((hit) => ({ value: worth(hit), tone: "ganado" as const })),
    { value: worth(hits + 1), tone: "ahora" as const },
    ...(view.asking ? [{ value: worth(hits + 2), tone: "sigue" as const }] : []),
  ];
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
  const how = mine?.how === "bote" ? `con un bote de ${mine.gain}` : mine?.how === "robo" ? `con un robo de ${mine.gain}` : "con un acierto";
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
  const premios: (Premio | null)[] = [
    state.bestPot && { label: "Bote más grande", playerId: state.bestPot.playerId, team: state.bestPot.team, value: state.bestPot.points },
    state.bestSteal && { label: "Mejor robo", playerId: state.bestSteal.playerId, team: state.bestSteal.team, value: state.bestSteal.points },
    hits && { label: alone ? "Aciertos" : "Más aciertos", playerId: hits.id, team: hits.team, value: hits.hits },
    state.mode === "clasico" && streak && streak.best >= 2 ? { label: "Racha más larga", playerId: streak.id, team: null, value: streak.best } : null,
    pushes && !alone && state.mode !== "clasico" ? { label: "Siguió más veces", playerId: pushes.id, team: pushes.team, value: pushes.pushes ?? 0 } : null,
    state.worstLoss ? { label: "El bote que más dolió", playerId: state.worstLoss.playerId, team: state.worstLoss.team, value: state.worstLoss.points, sad: true } : null,
  ];
  const real = premios.filter((premio): premio is Premio => premio != null);
  // Five only happen in «Equipos»: the steal says more than who went on.
  return real.length > 4 ? real.filter((premio) => premio.label !== "Siguió más veces") : real;
};

/** The categories still to come in this round. */
export const despues = (state: GrupoState) => state.categories.slice(state.categoryIndex + 1).map((id) => GRUPO_CATEGORIES[id].label);

/** The category's name on the table. */
export const categoriaDe = (state: GrupoState) => GRUPO_CATEGORIES[currentCategory(state)];
