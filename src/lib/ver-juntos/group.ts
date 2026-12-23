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
