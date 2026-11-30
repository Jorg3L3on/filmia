"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, titles } from "@/db";
import { forgetUserAffinity } from "@/lib/affinity-store";
import { validEntry, upsertEntry } from "@/lib/gusto/never-list";
import { updateNeverList } from "@/lib/gusto/store";
import { MEMORY_BATCH_MAX, paraTiLens } from "@/lib/para-ti/memory";
import { catalogExists, forgetParaTiCaches, PARA_TI_DISMISS_KIND, PARA_TI_LENS } from "@/lib/para-ti/store";
import { revalidateWatchlistSurfaces } from "@/lib/revalidate-surfaces";
import { requireUserId } from "@/lib/session";
import { ensureOwnTitleFor, removeFromWatchlistFor } from "@/lib/title-writes";
import { deleteLatestPickEvent, recordPickEvents, scheduleTonightRecompute } from "@/lib/tonight-store";
import { anthropic, classifyAnthropicError, pauseAi, readAiGate } from "@/lib/ai/store";
import { recordApiCall } from "@/lib/api-usage";
import { RATE_LIMITS, RATE_LIMIT_MESSAGE, checkRateLimit } from "@/lib/rate-limit";
import { postgresRateLimitStore } from "@/lib/rate-limit-store";
import { readTypedRequest, type TypedResult } from "@/lib/sesion/typed";

export type ParaTiActionResult = { ok: true } | { ok: false; error: string };

const CATALOG_ID = /^[a-z0-9_-]{4,64}$/i;

/**
 * «No me interesa» on a Para ti title (FIL-I60-3): a `less_like` PickEvent on the film for the
 * signed-in person only. It never shows in Para ti again, and Hoy's recommendations drop it too.
 */
export const dismissParaTi = async (catalogId: string): Promise<ParaTiActionResult> => {
  const userId = await requireUserId();
  if (typeof catalogId !== "string" || !CATALOG_ID.test(catalogId) || !(await catalogExists(catalogId))) {
    return { ok: false, error: "No encontramos ese título." };
  }
  await recordPickEvents(userId, [{ catalogId, kind: PARA_TI_DISMISS_KIND, lens: PARA_TI_LENS }]);
  forgetUserAffinity(userId);
  scheduleTonightRecompute(userId);
  revalidatePath("/para-ti");
  revalidatePath("/");
  return { ok: true };
};

/** «Deshacer»: removes the person's own latest dismissal of that film, nobody else's. */
export const undoDismissParaTi = async (catalogId: string): Promise<ParaTiActionResult> => {
  const userId = await requireUserId();
  if (typeof catalogId !== "string" || !CATALOG_ID.test(catalogId)) {
    return { ok: false, error: "No encontramos ese título." };
  }
  const removed = await deleteLatestPickEvent(userId, PARA_TI_DISMISS_KIND, { catalogId });
  if (!removed) {
    return { ok: false, error: "Ya no estaba descartado." };
  }
  forgetUserAffinity(userId);
  scheduleTonightRecompute(userId);
  revalidatePath("/para-ti");
  revalidatePath("/");
  return { ok: true };
};

/**
 * «Deshacer» on «Guardar» (FIL-I60-6): out of Quiero ver again. When the save had just created the
 * person's Title (and nothing was added to it since: unwatched, unrated), the Title goes too, so the
 * film is back on the shelf; a Title they already had only leaves Quiero ver.
 */
export const undoSaveParaTi = async (titleId: string, created: boolean): Promise<ParaTiActionResult> => {
  const userId = await requireUserId();
  if (typeof titleId !== "string" || !CATALOG_ID.test(titleId)) {
    return { ok: false, error: "No encontramos ese título." };
  }
  const owned = await db.query.titles.findFirst({
    where: and(eq(titles.id, titleId), eq(titles.userId, userId)),
    columns: { id: true },
  });
  if (!owned) {
    return { ok: false, error: "No encontramos ese título." };
  }
  await removeFromWatchlistFor(userId, titleId);
  if (created) {
    await db
      .delete(titles)
      .where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.watchedAt), isNull(titles.rating)));
  }
  forgetUserAffinity(userId);
  revalidateWatchlistSurfaces(titleId);
  revalidatePath("/para-ti");
  return { ok: true };
};

// ── FIL-I64-6 · «No me interesa» with a why, and the mazo's memory ──────────────────────

const ANTOJO = /^[a-z]{3,12}$/;
const VEIN = /^[a-z0-9-]{1,40}$/;

export type DismissWhy = "seen" | "never" | "type" | "today";

export type DismissWhyInput = {
  catalogId: string;
  why: DismissWhy;
  antojo: string;
  vein?: string | null;
  /** «No veo …»: the entry the chip stands for. */
  never?: { type: string; value: string } | null;
  /** «Ya la vi»: the film, to create the person's Title when they never had it. */
  film?: { tmdbId: number; kind: "MOVIE" | "SERIES"; name: string; year: number | null; posterPath: string | null } | null;
};

export type DismissWhyResult =
  | { ok: true; titleId?: string; created?: boolean }
  | { ok: false; error: string };

const lensOf = (input: Pick<DismissWhyInput, "antojo" | "vein">) =>
  paraTiLens(ANTOJO.test(input.antojo) ? input.antojo : "para-ti", input.vein && VEIN.test(input.vein) ? input.vein : null);

const refreshParaTi = (userId: string) => {
  forgetUserAffinity(userId);
  scheduleTonightRecompute(userId);
  revalidatePath("/para-ti");
  revalidatePath("/");
};

/**
 * The why after «No me interesa» (FIL-I64-6). «Ya la vi» marks it watched without a date (the
 * toast then asks «Me gustó / No tanto»); «No veo …» adds a confirmed never-list entry; «No este
 * tipo» is today's dismissal, tagged with the vein; «Hoy no» hides it two weeks with no taste effect.
 */
export const dismissParaTiWithWhy = async (input: DismissWhyInput): Promise<DismissWhyResult> => {
  const userId = await requireUserId();
  if (!input || typeof input.catalogId !== "string" || !CATALOG_ID.test(input.catalogId) || !(await catalogExists(input.catalogId))) {
    return { ok: false, error: "No encontramos ese título." };
  }
  const lens = lensOf(input);
  switch (input.why) {
    case "seen": {
      const film = input.film;
      if (!film || !Number.isInteger(film.tmdbId) || (film.kind !== "MOVIE" && film.kind !== "SERIES")) {
        return { ok: false, error: "No encontramos ese título." };
      }
      const { titleId, created } = await ensureOwnTitleFor(userId, film);
      await db
        .update(titles)
        .set({ watchedAt: new Date(), watchedUndated: true, updatedAt: new Date() })
        .where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.watchedAt)));
      refreshParaTi(userId);
      revalidateWatchlistSurfaces(titleId);
      return { ok: true, titleId, created };
    }
    case "never": {
      const entry = validEntry(input.never?.type, input.never?.value);
      if (!entry) return { ok: false, error: "No entendimos ese cambio." };
      await updateNeverList(userId, (list) => upsertEntry(list, { ...entry, source: "person", state: "confirmed" }, new Date()));
      forgetParaTiCaches();
      refreshParaTi(userId);
      return { ok: true };
    }
    case "type":
      await recordPickEvents(userId, [{ catalogId: input.catalogId, kind: PARA_TI_DISMISS_KIND, lens }]);
      refreshParaTi(userId);
      return { ok: true };
    case "today":
      await recordPickEvents(userId, [{ catalogId: input.catalogId, kind: "not_today", lens }]);
      revalidatePath("/para-ti");
      return { ok: true };
    default:
      return { ok: false, error: "No entendimos ese cambio." };
  }
};

/** «Deshacer» of a why: puts back exactly what that choice wrote, for this person only. */
export const undoDismissParaTiWithWhy = async (
  input: DismissWhyInput & { titleId?: string; created?: boolean },
): Promise<ParaTiActionResult> => {
  const userId = await requireUserId();
  if (!input || typeof input.catalogId !== "string" || !CATALOG_ID.test(input.catalogId)) {
    return { ok: false, error: "No encontramos ese título." };
  }
  switch (input.why) {
    case "seen": {
      if (typeof input.titleId !== "string" || !CATALOG_ID.test(input.titleId)) return { ok: false, error: "No encontramos ese título." };
      const owned = and(eq(titles.id, input.titleId), eq(titles.userId, userId), eq(titles.watchedUndated, true), isNull(titles.rating));
      if (input.created) {
        await db.delete(titles).where(and(owned, isNull(titles.impliedRating)));
      }
      await db.update(titles).set({ watchedAt: null, watchedUndated: false, impliedRating: null, updatedAt: new Date() }).where(owned);
      revalidateWatchlistSurfaces(input.titleId);
      break;
    }
    case "never": {
      const entry = validEntry(input.never?.type, input.never?.value);
      if (!entry) return { ok: false, error: "No entendimos ese cambio." };
      await updateNeverList(userId, (list) => list.filter((item) => !(item.type === entry.type && item.value === entry.value)));
      forgetParaTiCaches();
      break;
    }
    case "type":
      if (!(await deleteLatestPickEvent(userId, PARA_TI_DISMISS_KIND, { catalogId: input.catalogId }))) {
        return { ok: false, error: "Ya no estaba descartado." };
      }
      break;
    case "today":
      if (!(await deleteLatestPickEvent(userId, "not_today", { catalogId: input.catalogId }))) {
        return { ok: false, error: "Ya no estaba escondido." };
      }
      break;
    default:
      return { ok: false, error: "No entendimos ese cambio." };
  }
  refreshParaTi(userId);
  return { ok: true };
};

export type MemoryWrite = { catalogId: string; kind: "dealt" | "passed" | "opened"; antojo: string; vein?: string | null };

/**
 * The mazo's memory (FIL-I64-6): cards that entered the shelf window, cards centred and passed,
 * and the vein of what was saved or set for tonight. One batched write per scroll pause.
 */
export const recordParaTiMemory = async (events: readonly MemoryWrite[]): Promise<ParaTiActionResult> => {
  const userId = await requireUserId();
  if (!Array.isArray(events) || events.length > MEMORY_BATCH_MAX) return { ok: false, error: "Demasiados eventos." };
  const valid = events.filter(
    (event) =>
      event &&
      typeof event.catalogId === "string" &&
      CATALOG_ID.test(event.catalogId) &&
      (event.kind === "dealt" || event.kind === "passed" || event.kind === "opened") &&
      typeof event.antojo === "string" &&
      ANTOJO.test(event.antojo),
  );
  await recordPickEvents(
    userId,
    valid.map((event) => ({ catalogId: event.catalogId, kind: event.kind, lens: lensOf(event) })),
  );
  return { ok: true };
};

/**
 * FIL-I65-4 · the typed request on La lectura: Claude Haiku turns the words into answers and hard
 * limits; the page applies them in the browser. Only the text travels. Refuses with the AI switch
 * off (the field is hidden then) and past 30 requests an hour per person.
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
