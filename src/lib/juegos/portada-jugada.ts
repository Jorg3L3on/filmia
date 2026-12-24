import { mxToday } from "@/lib/cine-core";
import { parseTitleGuess } from "@/lib/juegos/diarias/core";
import { answerDetalle, openDetalle } from "@/lib/juegos/diarias/detalle-store";
import { answerLinea, openLinea } from "@/lib/juegos/diarias/linea-store";
import { DETALLE_LEVELS } from "@/lib/juegos/diarias/detalle";
import { answerReparto, openReparto } from "@/lib/juegos/diarias/reparto-store";
import { isMayorGuess } from "@/lib/juegos/mayor/core";
import { answerMayor, openDailyMayor } from "@/lib/juegos/mayor/store";
import { diferencia, unitsOf } from "@/lib/juegos/mayor/texto";

/**
 * A move made on the portada of Extras (FIL-104). This is where the person's daily starts: looking at
 * the portada stores nothing, the first answer opens the partida and is judged by the game's own
 * store, and the game goes on from the next step.
 */

export type JugadaResultado =
  | {
      ok: true;
      correct: boolean;
      /** What the card says now: «¡Bien! 0.2 menos». */
      dice: string;
      /** The way on: «Seguir, van 1 de 10». */
      sigue: string;
      /** What the move uncovered: the hidden number, or the year of the card. */
      valor: string | null;
      /** The film, only when the move guessed it. */
      posterPath: string | null;
    }
  | { ok: false; error: string };

const no = (error: string): JugadaResultado => ({ ok: false, error });
const VIEJA = "Esa ya la contestaste.";
const NO_ABRE = "No pudimos abrir la diaria ahora. Vuelve a intentarlo en un momento.";
const NO_VALE = "Respuesta no válida.";

/**
 * Plays `jugada` as step `step` of today's daily `id`. `day` is the day the card was drawn for: past
 * midnight it no longer counts against the new round. A malformed move never opens a partida.
 */
export const jugarDesdePortada = async (
  userId: string,
  input: { id: unknown; day: unknown; step: unknown; jugada: unknown },
  now = new Date(),
): Promise<JugadaResultado> => {
  const { id, day, jugada } = input;
  const step = input.step as number;
  if (!Number.isInteger(step) || step < 0) return no(NO_VALE);
  if (day !== mxToday(now)) return no("Ya cambió la diaria. Esta es la de hoy.");

  if (id === "mayor") {
    if (!isMayorGuess(jugada)) return no(NO_VALE);
    const opened = await openDailyMayor(userId, now);
    if (opened.status !== "ok") return no(NO_ABRE);
    const shown = opened.view.step;
    if (!shown || shown.index !== step) return no(VIEJA);
    const outcome = await answerMayor(userId, opened.view.partidaId, step, jugada, now);
    if (!outcome.ok) return no(outcome.error);
    const from = unitsOf(opened.view.lens, shown.left.value);
    const to = unitsOf(opened.view.lens, outcome.revealed);
    const cuanto = from != null && to != null ? diferencia(opened.view.lens, from, to) : "";
    return {
      ok: true,
      correct: outcome.correct,
      dice: outcome.correct ? `¡Bien! ${cuanto}`.trim() : cuanto ? `No era: ${cuanto}` : "No era",
      sigue: outcome.view.finished ? "Ver resultado" : `Seguir, van ${outcome.view.answers.length} de ${outcome.view.total}`,
      valor: outcome.revealed,
      posterPath: null,
    };
  }

  if (id === "linea") {
    if (!Number.isInteger(jugada) || (jugada as number) < 0) return no(NO_VALE);
    const opened = await openLinea(userId, now);
    if (opened.status !== "ok") return no(NO_ABRE);
    const outcome = await answerLinea(userId, opened.view.partidaId, step, jugada as number, now);
    if (!outcome.ok) return no(outcome.error);
    return {
      ok: true,
      correct: outcome.correct,
      dice: outcome.correct ? `¡Bien! Es de ${outcome.year}` : `No era: es de ${outcome.year}`,
      sigue: outcome.view.finished ? "Ver resultado" : `Seguir, van ${outcome.view.marks.length} de ${outcome.view.total}`,
      valor: String(outcome.year),
      posterPath: null,
    };
  }

  const guess = parseTitleGuess(jugada);
  if (!guess) return no(NO_VALE);

  if (id === "detalle") {
    const opened = await openDetalle(userId, now);
    if (opened.status !== "ok") return no(NO_ABRE);
    const at = opened.view.current;
    const outcome = await answerDetalle(userId, opened.view.partidaId, step, guess, now);
    if (!outcome.ok) return no(outcome.error);
    const poster = at == null ? undefined : outcome.view.posters[at];
    return {
      ok: true,
      correct: outcome.correct,
      dice: outcome.correct ? `¡Era! ${guess.name}` : `No es ${guess.name}`,
      sigue: outcome.view.finished
        ? "Ver resultado"
        : outcome.correct
          ? `Seguir, póster ${(outcome.view.current ?? 0) + 1} de ${outcome.view.posters.length}`
          : `Seguir, paso ${poster?.level ?? 2} de ${DETALLE_LEVELS}`,
      valor: null,
      posterPath: outcome.correct ? (poster?.reveal?.posterPath ?? null) : null,
    };
  }

  if (id === "reparto") {
    const opened = await openReparto(userId, now);
    if (opened.status !== "ok") return no(NO_ABRE);
    const outcome = await answerReparto(userId, opened.view.partidaId, step, guess, now);
    if (!outcome.ok) return no(outcome.error);
    return {
      ok: true,
      correct: outcome.correct,
      dice: outcome.correct ? `¡Era! ${guess.name}` : `No es ${guess.name}`,
      sigue: outcome.view.finished ? "Ver resultado" : `Seguir, van ${outcome.view.tries} de ${outcome.view.maxTries}`,
      valor: null,
      posterPath: outcome.correct ? (outcome.view.answer?.posterPath ?? null) : null,
    };
  }

  return no(NO_VALE);
};
