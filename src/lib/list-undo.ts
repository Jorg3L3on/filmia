import { createHmac, timingSafeEqual } from "node:crypto";
import { resolveAuthSecret } from "@/lib/auth/constants";

/**
 * «Deshacer» after «Quitar de la lista» (FIL-146). Taking a title off a list deletes its row, so the
 * browser holds what the row said until the toast goes. It comes back signed: the place, the note
 * and who added it are the server's own words, and an editor cannot write them in someone's name.
 */
export type RemovedListItem = {
  listId: string;
  catalogId: string;
  addedByUserId: string | null;
  position: number;
  queueNote: string | null;
  addedAt: string;
  chosenAt: string | null;
  chosenByUserId: string | null;
};

const UNDO_MS = 60 * 60 * 1000;

const sign = (body: string, userId: string, secret: string) =>
  createHmac("sha256", secret).update(`filmia-list-undo:v1:${userId}:${body}`).digest("base64url");

export const signListUndo = (row: RemovedListItem, userId: string, now = Date.now()) => {
  const secret = resolveAuthSecret();
  if (!secret) {
    return null;
  }
  const body = Buffer.from(JSON.stringify({ row, until: now + UNDO_MS })).toString("base64url");
  return `${body}.${sign(body, userId, secret)}`;
};

/** The row a token names, or null: not ours, for another person, or too old. */
export const readListUndo = (token: unknown, userId: string, now = Date.now()): RemovedListItem | null => {
  const secret = resolveAuthSecret();
  if (!secret || typeof token !== "string") {
    return null;
  }
  const [body, given, ...rest] = token.split(".");
  if (!body || !given || rest.length > 0) {
    return null;
  }
  const expected = Buffer.from(sign(body, userId, secret));
  const actual = Buffer.from(given);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }
  const { row, until } = JSON.parse(Buffer.from(body, "base64url").toString()) as { row: RemovedListItem; until: number };
  return until > now ? row : null;
};
