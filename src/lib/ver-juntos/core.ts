/* eslint-disable @typescript-eslint/no-unused-vars -- skeleton: later steps use these parameters */
/**
 * FIL-I68 «Ver juntos»: names and pure rules of the room for two. Skeleton: the functions
 * the later steps fill in are declared here with their final names and throw until then.
 */

export const VER_JUNTOS_PATH = "/ver-juntos";
export const ROOM_TTL_HOURS = 48;
export const DECK_SIZE = 24;
export const NEXT_ROUND_SIZE = 20;

export type Voter = "host" | "guest";
export type CardSource = "ambos" | "plataformas";
export type RoomState = "esperando-invitado" | "votando" | "esperando-al-otro" | "resultado";

export type RoomCard = {
  id: string;
  catalogId: string;
  position: number;
  source: CardSource;
  title: string;
  year: number | null;
  posterPath: string | null;
};

export type RoomMatch = { cardId: string; title: string; platform: string | null };

export type RoomResult = {
  /** 0 to 100; `null` while it cannot be computed. */
  compatibility: number | null;
  matches: RoomMatch[];
  /** Shown when there are no matches: the two closest cards. */
  closest: RoomMatch[];
};

export const roomPath = (token: string) => `${VER_JUNTOS_PATH}/sala/${token}`;

/** The empty screens of the skeleton, in the order a pair walks them. */
export const SCREENS = [
  { key: "crear", label: "Crear sala", path: VER_JUNTOS_PATH },
  { key: "deslizar", label: "Deslizar", path: `${VER_JUNTOS_PATH}/deslizar` },
  { key: "espera", label: "Espera", path: `${VER_JUNTOS_PATH}/espera` },
  { key: "resultado", label: "Resultado", path: `${VER_JUNTOS_PATH}/resultado` },
] as const;

export const expiresAtOf = (from: Date) => new Date(from.getTime() + ROOM_TTL_HOURS * 3_600_000);

export const isExpired = (expiresAt: Date, now: Date) => expiresAt.getTime() <= now.getTime();

const notBuilt = (name: string): never => {
  throw new Error(`ver-juntos: ${name} is built in a later step`);
};

/** Step 2: create a room and return its one-use link token. */
export const createRoom = (_hostUserId: string): Promise<{ roomId: string; token: string }> => notBuilt("createRoom");
/** Step 2: the guest opens the link; a used or expired one answers with a reason. */
export const joinRoom = (_token: string): Promise<{ ok: true; roomId: string } | { ok: false; reason: "usado" | "caducado" | "no-existe" }> =>
  notBuilt("joinRoom");
/** Step 3: the same 24 cards, same order for both: both Quiero ver first, then new on both platforms. */
export const buildDeck = (_roomId: string, _round: number): Promise<RoomCard[]> => notBuilt("buildDeck");
/** Step 4: save one vote; `undoLastVote` removes the voter's latest one. */
export const castVote = (_cardId: string, _voter: Voter, _yes: boolean): Promise<void> => notBuilt("castVote");
export const undoLastVote = (_roomId: string, _voter: Voter): Promise<void> => notBuilt("undoLastVote");
/** Step 5: matches and compatibility; never exposes a single vote of the other person. */
export const roomResult = (_roomId: string): Promise<RoomResult> => notBuilt("roomResult");
/** Step 6: another round of 20 new cards. */
export const startNextRound = (_roomId: string): Promise<void> => notBuilt("startNextRound");

/** Sample data for the empty screens (no database): ids are derived from the ticket key. */
export const SAMPLE_CARDS: RoomCard[] = [
  { id: "fil-i68-1-card-1", catalogId: "fil-i68-1-cat-1", position: 1, source: "ambos", title: "Película de ejemplo", year: 2021, posterPath: null },
  { id: "fil-i68-1-card-2", catalogId: "fil-i68-1-cat-2", position: 2, source: "plataformas", title: "Serie de ejemplo", year: 2023, posterPath: null },
];

export const SAMPLE_RESULT: RoomResult = {
  compatibility: 72,
  matches: [{ cardId: "fil-i68-1-card-1", title: "Película de ejemplo", platform: "Netflix" }],
  closest: [],
};
