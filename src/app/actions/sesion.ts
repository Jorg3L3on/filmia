"use server";

import { createId } from "@paralleldrive/cuid2";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, sessionEvents, titles } from "@/db";
import { forgetUserAffinity } from "@/lib/affinity-store";
import { anthropic, classifyAnthropicError, pauseAi, readAiGate } from "@/lib/ai/store";
import { recordApiCall } from "@/lib/api-usage";
import { catalogIdFor, findCatalogByTmdb } from "@/lib/catalog";
import { RATE_LIMITS, RATE_LIMIT_MESSAGE, checkRateLimit } from "@/lib/rate-limit";
import { postgresRateLimitStore } from "@/lib/rate-limit-store";
import { revalidateWatchlistSurfaces } from "@/lib/revalidate-surfaces";
import { SESSION_ID, cleanEvents } from "@/lib/sesion/events";
import { parseTitleKey } from "@/lib/sesion/payload";
import { readTypedRequest, type TypedResult } from "@/lib/sesion/typed";
import { requireUserId } from "@/lib/session";
import { ensureOwnTitleFor, removeFromWatchlistFor } from "@/lib/title-writes";
import { deleteLatestPickEvent, recordPickEvents, scheduleTonightRecompute } from "@/lib/tonight-store";

/**
 * FIL-I65-5 · the server side of a Para ti session. The page ranks in the browser; these record
 * what happened and write the person's choices. Titles arrive as `M603` / `S1396` keys.
 */

export type SesionResult = { ok: true } | { ok: false; error: string };

const NOT_FOUND = "No encontramos ese título.";
const LENS = "para-ti";

const refresh = (userId: string) => {
  forgetUserAffinity(userId);
  scheduleTonightRecompute(userId);
  revalidatePath("/para-ti");
  revalidatePath("/");
};

/** Session events, cleaned: unknown kinds, dials and every free-text field are dropped. */
export const recordSesionEvents = async (sessionId: string, raw: unknown): Promise<SesionResult> => {
  const userId = await requireUserId();
  if (typeof sessionId !== "string" || !SESSION_ID.test(sessionId)) return { ok: false, error: "Sesión no válida." };
  const events = cleanEvents(raw);
  if (events.length === 0) return { ok: true };
  const now = Date.now();
  await db.insert(sessionEvents).values(
    events.map((event, at) => ({
      id: createId(),
      userId,
      sessionId,
      kind: event.kind,
      dial: event.dial,
      side: event.side,
      catalogId: event.title ? catalogIdFor(event.title.kind, event.title.tmdbId) : null,
      position: event.position,
      // Kept in the order they happened within one call.
      createdAt: new Date(now + at),
    })),
  ).onConflictDoNothing();
  return { ok: true };
};

const catalogOf = async (key: unknown) => {
  const title = parseTitleKey(key);
  if (!title) return null;
  const row = await findCatalogByTmdb(title.tmdbId, title.kind);
  return row ? { ...title, catalogId: row.id, row } : null;
};

/** «No me interesa»: never shown again (Hoy reads it too). */
export const dismissFromSesion = async (key: string): Promise<SesionResult> => {
  const userId = await requireUserId();
  const found = await catalogOf(key);
  if (!found) return { ok: false, error: NOT_FOUND };
  await recordPickEvents(userId, [{ catalogId: found.catalogId, kind: "less_like", lens: LENS }]);
  refresh(userId);
  return { ok: true };
};

export const undoDismissFromSesion = async (key: string): Promise<SesionResult> => {
  const userId = await requireUserId();
  const found = await catalogOf(key);
  if (!found) return { ok: false, error: NOT_FOUND };
  if (!(await deleteLatestPickEvent(userId, "less_like", { catalogId: found.catalogId }))) return { ok: false, error: "Ya no estaba descartado." };
  refresh(userId);
  return { ok: true };
};

/**
 * «Deshacer» on «Guardar» (FIL-I60-6): out of Quiero ver again. When the save had just created the
 * person's Title (and nothing was added to it since: unwatched, unrated), the Title goes too; a
 * Title they already had only leaves Quiero ver.
 */
export const undoSaveFromSesion = async (titleId: string, created: boolean): Promise<SesionResult> => {
  const userId = await requireUserId();
  if (typeof titleId !== "string" || !/^[a-z0-9_-]{4,64}$/i.test(titleId)) return { ok: false, error: NOT_FOUND };
  const owned = await db.query.titles.findFirst({ where: and(eq(titles.id, titleId), eq(titles.userId, userId)), columns: { id: true } });
  if (!owned) return { ok: false, error: NOT_FOUND };
  await removeFromWatchlistFor(userId, titleId);
  if (created) {
    await db.delete(titles).where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.watchedAt), isNull(titles.rating)));
  }
  forgetUserAffinity(userId);
  revalidateWatchlistSurfaces(titleId);
  revalidatePath("/para-ti");
  return { ok: true };
};

export type SeenResult = { ok: true; titleId: string; created: boolean } | { ok: false; error: string };

/** «Ya la vi»: into the library as watched, without a date (the diary skips it). */
export const seenFromSesion = async (key: string): Promise<SeenResult> => {
  const userId = await requireUserId();
  const found = await catalogOf(key);
  if (!found) return { ok: false, error: NOT_FOUND };
  const { titleId, created } = await ensureOwnTitleFor(userId, {
    tmdbId: found.tmdbId,
    kind: found.kind,
    name: found.row.name,
    year: found.row.year,
    posterPath: found.row.posterPath,
  });
  await db
    .update(titles)
    .set({ watchedAt: new Date(), watchedUndated: true, updatedAt: new Date() })
    .where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.watchedAt)));
  refresh(userId);
  revalidateWatchlistSurfaces(titleId);
  return { ok: true, titleId, created };
};

/** «Deshacer» of «Ya la vi»: puts back exactly what it wrote. */
export const undoSeenFromSesion = async (titleId: string, created: boolean): Promise<SesionResult> => {
  const userId = await requireUserId();
  if (typeof titleId !== "string" || !/^[a-z0-9_-]{4,64}$/i.test(titleId)) return { ok: false, error: NOT_FOUND };
  const owned = and(eq(titles.id, titleId), eq(titles.userId, userId), eq(titles.watchedUndated, true), isNull(titles.rating));
  if (created) await db.delete(titles).where(and(owned, isNull(titles.impliedRating)));
  await db.update(titles).set({ watchedAt: null, watchedUndated: false, updatedAt: new Date() }).where(owned);
  refresh(userId);
  revalidateWatchlistSurfaces(titleId);
  return { ok: true };
};

/**
 * The typed request (FIL-I65-4): Claude Haiku turns the words into answers and hard limits; the
 * page applies them in the browser. Only the text travels, and it is never stored. Refuses with
 * the AI switch off (the field is hidden then) and past 30 requests an hour per person.
 */
export const readTypedParaTi = async (text: string): Promise<TypedResult> => {
  const userId = await requireUserId();
  const limit = await checkRateLimit(postgresRateLimitStore, [{ rule: RATE_LIMITS.pideAccount, subject: userId }]);
  if (!limit.ok) return { ok: false, error: RATE_LIMIT_MESSAGE };
  try {
    return await readTypedRequest(text, {
      gate: readAiGate,
      countCall: () => recordApiCall("anthropic"),
      ask: async (params) => {
        const message = await anthropic().messages.create(params as Parameters<ReturnType<typeof anthropic>["messages"]["create"]>[0]);
        if (!("content" in message) || message.stop_reason === "refusal") return null;
        const block = message.content.find((item) => item.type === "text");
        return block && block.type === "text" ? block.text : null;
      },
    });
  } catch (error) {
    const stop = classifyAnthropicError(error);
    if (stop) await pauseAi(stop.reason);
    console.error("[para-ti] pide", error instanceof Error ? error.message.slice(0, 200) : error);
    return { ok: false, error: "No pude leer eso ahora. Responde las preguntas mientras tanto." };
  }
};
