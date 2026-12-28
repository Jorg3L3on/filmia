/* eslint-disable @typescript-eslint/no-unused-vars -- skeleton: later steps use these parameters */
/**
 * FIL-I68 «Ver juntos»: names and pure rules of the room for two. Skeleton: the functions
 * the later steps fill in are declared here with their final names and throw until then.
 */

import type { Platform } from "@/db/enums";

export const VER_JUNTOS_PATH = "/ver-juntos";
export const ROOM_TTL_HOURS = 48;
export const DECK_SIZE = 24;
export const NEXT_ROUND_SIZE = 20;

export type Voter = "host" | "guest";
/** Key a person's votes are saved under: «host» or «guest» in a room for two, the member id in a group. */
export type VoterKey = string;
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

export type RoomMatch = {
  cardId: string;
  title: string;
  year: number | null;
  posterPath: string | null;
  kind: "MOVIE" | "SERIES";
  /** TMDB id, to look up the service's own id for the title. */
  tmdbId: number | null;
  /** The service both have (`Platform` key) and its name; `null` when none fits both. */
  platformKey: Platform | null;
  platform: string | null;
};

export type RoomResult = {
  /** 0 to 100; `null` while it cannot be computed. */
  compatibility: number | null;
  matches: RoomMatch[];
  /** Shown when there are no matches: the two closest cards. */
  closest: RoomMatch[];
};

/** Cookie that carries the key of a guest without an account (set when the link is opened). */
export const GUEST_COOKIE = "filmia-sala-invitado";

/** Who is this person in the room? An account wins; a guest without one is known by the cookie key. */
export const voterOf = (
  room: { hostUserId: string | null; guestUserId: string | null; guestKey: string | null },
  who: { userId: string | null; guestKey: string | null },
): Voter | null => {
  if (who.userId && room.hostUserId === who.userId) return "host";
  if (who.userId && room.guestUserId === who.userId) return "guest";
  if (who.guestKey && room.guestKey && room.guestKey === who.guestKey) return "guest";
  return null;
};

/** The card to show after a reload: the first one this person has not voted yet (`null` when all are done). */
export const firstUnvotedIndex = (cardIds: readonly string[], votedIds: ReadonlySet<string>): number | null => {
  const index = cardIds.findIndex((id) => !votedIds.has(id));
  return index === -1 ? null : index;
};

/** A swipe counts as a vote past this share of the card's width (or on a fast flick). */
export const SWIPE_THRESHOLD = 0.3;
export const swipeVerdict = (dx: number, width: number, velocityX = 0): boolean | null => {
  if (width <= 0) return null;
  if (Math.abs(dx) >= width * SWIPE_THRESHOLD || (Math.abs(velocityX) > 0.6 && Math.abs(dx) > 24)) {
    return dx > 0;
  }
  return null;
};

/** FIL-IDEA46 · the room screen: one address per room that always leads to the step it is on. */
export const roomScreenPath = (roomId: string) => `${VER_JUNTOS_PATH}/sala/${roomId}`;

/** FIL-IDEA46 · one open room in «Tus salas»: who is in it and what step it is on. */
export type OpenRoom = {
  id: string;
  /** The other person's name; «Tu invitado» for a guest without an account, `null` while nobody joined. */
  partner: string | null;
  /** People in a group room; `null` in a room for two. */
  group: number | null;
  state: RoomState;
  round: number;
  expiresAt: string;
};

/** FIL-IDEA46 · what each person has answered: counts only, never the other one's answers. */
export type RoomProgress = { total: number; mine: number; theirs: number; joined: boolean };

/** The name a guest without an account gets in the room (no step asks for one). */
export const GUEST_NAME = "Tu invitado";

/** What «Tus salas» says about the step a room is on. */
export const ROOM_STATE_LABEL: Record<RoomState, string> = {
  "esperando-invitado": "Esperando a que entre",
  votando: "Deslizando",
  "esperando-al-otro": "Esperando a la otra persona",
  resultado: "Resultado listo",
};

/** The step of a room as its row says it; a group waits for more than one person. */
export const roomStateLabel = (room: Pick<OpenRoom, "state" | "group">): string =>
  room.group === null
    ? ROOM_STATE_LABEL[room.state]
    : room.state === "esperando-invitado"
      ? "Esperando a que entren"
      : room.state === "esperando-al-otro"
        ? "Esperando al grupo"
        : ROOM_STATE_LABEL[room.state];

/** «Grupo · 6 personas». */
export const groupLabel = (people: number) => `Grupo · ${people} ${people === 1 ? "persona" : "personas"}`;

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
/** Step 3 lives in `deck-store.ts` (`buildDeck`): it reads the database, so it stays out of this client-safe module. */
/** Step 4 (votes.ts): `castVote` saves one vote, `undoLastVote` removes the voter's latest one. */
/** Step 5 lives in `match.ts` (rules) and `match-store.ts` (`loadRoomResult`): never exposes a single vote of the other person. */
/** Step 6 lives in `round-store.ts` (`startNextRound`): another round of 20 new cards. */

/** Sample data for the empty screens (no database): ids are derived from the ticket key. */
export const SAMPLE_CARDS: RoomCard[] = [
  { id: "fil-i68-1-card-1", catalogId: "fil-i68-1-cat-1", position: 1, source: "ambos", title: "Película de ejemplo", year: 2021, posterPath: null },
  { id: "fil-i68-1-card-2", catalogId: "fil-i68-1-cat-2", position: 2, source: "plataformas", title: "Serie de ejemplo", year: 2023, posterPath: null },
];

/** FIL-IDEA46 · sample rows for the empty room screens; ids carry the idea key so they never collide. */
export const SAMPLE_OPEN_ROOMS: OpenRoom[] = [
  { id: "fil-idea46-sala-1", partner: null, group: null, state: "esperando-invitado", round: 1, expiresAt: "2026-12-20T12:00:00.000Z" },
  { id: "fil-idea46-sala-2", partner: GUEST_NAME, group: null, state: "votando", round: 1, expiresAt: "2026-12-20T12:00:00.000Z" },
];

export const SAMPLE_PROGRESS: RoomProgress = { total: 24, mine: 9, theirs: 14, joined: true };

export const SAMPLE_RESULT: RoomResult = {
  compatibility: 72,
  matches: [
    { cardId: "fil-i68-1-card-1", title: "Película de ejemplo", year: 2021, posterPath: null, kind: "MOVIE", tmdbId: null, platformKey: "NETFLIX", platform: "Netflix" },
  ],
  closest: [],
};
