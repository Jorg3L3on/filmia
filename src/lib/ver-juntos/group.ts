/**
 * FIL-IDEA58 «Ver juntos» para 3 a 6 personas. Skeleton: names and pure rules of a group room;
 * later steps fill in the stores and screens.
 */

export const GROUP_MAX = 6;
/** People a room made before groups holds. */
export const PAIR_SIZE = 2;
/** How many people must finish before anyone can see the result. */
export const MIN_FINISHED_FOR_RESULT = 2;

export type RoomMember = {
  id: string;
  /** Key the person's votes are saved under: «host», «guest» or the member id. */
  voter: string;
  name: string;
  /** Cards answered in the current round; counts only, never what they answered. */
  answered: number;
  finished: boolean;
};

/** «Sala llena»: no seat is left. */
export const isRoomFull = (memberCount: number, capacity: number): boolean => memberCount >= Math.min(capacity, GROUP_MAX);

/** The result opens once enough people finished. */
export const canShowResult = (members: Pick<RoomMember, "finished">[]): boolean =>
  members.filter((m) => m.finished).length >= MIN_FINISHED_FOR_RESULT;

type Progress = { answered: number; total: number; me: boolean };

/**
 * FIL-141 · what comes next for the person looking at the room of a group: swipe, wait for someone
 * else to finish, or the result. Whoever is still swiping keeps their cards even if there is a result.
 */
export const groupStep = (roomId: string, faces: readonly Progress[]): { note: string | null; action: { label: string; href: string } | null } => {
  const done = (face: Progress) => face.total > 0 && face.answered >= face.total;
  const mine = faces.find((face) => face.me);
  if (!mine || !done(mine)) {
    return {
      note: null,
      action: { label: mine && mine.answered > 0 ? "Seguir deslizando" : "Entrar a deslizar", href: `/ver-juntos/deslizar?sala=${roomId}` },
    };
  }
  if (!canShowResult(faces.map((face) => ({ finished: done(face) })))) {
    return { note: "Ya terminaste. El resultado sale en cuanto termine otra persona; esta pantalla se actualiza sola.", action: null };
  }
  const missing = faces.filter((face) => !done(face)).length;
  return {
    note: missing === 0 ? "Ya terminaron todos." : missing === 1 ? "Ya hay resultado. Falta 1 persona y puede cambiar." : `Ya hay resultado. Faltan ${missing} personas y puede cambiar.`,
    action: { label: "Ver el resultado", href: `/ver-juntos/resultado?sala=${roomId}` },
  };
};
