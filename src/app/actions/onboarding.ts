"use server";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { catalog, db, listItems, lists, titles, users, type TitleKind } from "@/db";
import { catalogIdOfOwnTitle, catalogIdOfTitle, deleteOwnListItemsOfTitle } from "@/lib/list-items";
import { refreshSessionUser } from "@/lib/auth";
import { upsertTitleFromTmdbForUser } from "@/lib/add-title-from-tmdb";
import { catalogEnrichmentPatch } from "@/lib/catalog-enrich-core";
import { isNeverShown } from "@/lib/gusto/never-list";
import { readNeverList } from "@/lib/gusto/store";
import { ensureDefaultLists, FAVORITAS_SLUG, WATCHLIST_SLUG } from "@/lib/lists";
import { resolveTitleMetadata } from "@/lib/metadata";
import { isOnboardingStepId, needsQuickPicks, type OnboardingStepId } from "@/lib/onboarding/steps";
import { getOnboardingLibrary, getPlatformSuggestions, type SuggestionItem } from "@/lib/onboarding/load";
import { payoffEmptyKind, pickPayoffCard, type PayoffPayload } from "@/lib/onboarding/payoff";
import type { YearPickState } from "@/lib/onboarding/year-grid";
import { formatAmbientRgb } from "@/lib/poster-ambient";
import { sampleAmbientFromPosterPath } from "@/lib/poster-ambient-server";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { runPool } from "@/lib/run-pool";
import { requireUserId } from "@/lib/session";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { computeTonightForUser, getTonightDecks, scheduleTonightRecompute } from "@/lib/tonight-store";
import { refillRecosIfThin } from "@/lib/tonight/reco-refill";
import { parseStoredWatchProviders } from "@/lib/watch-providers";
import { refreshWatchProvidersMx } from "@/lib/watch-providers-cache";
import { withTimeout } from "@/lib/with-timeout";

export type TmdbPickInput = {
  tmdbId: number;
  kind: TitleKind;
  name: string;
  originalName?: string | null;
  year?: number | null;
  posterPath?: string | null;
};

export type PickResult =
  | { ok: true; titleId: string; created: boolean; ambient: string | null }
  | { ok: false; error: string };

const FAVORITE_RATING = 10;
const PAYOFF_ENRICH_TIMEOUT_MS = 4000;

/** Resume pointer. Only while gated: once onboardedAt is set the Bienvenida never runs again. */
export const saveOnboardingStep = async (step: OnboardingStepId) => {
  if (!isOnboardingStepId(step)) {
    return;
  }
  const userId = await requireUserId();
  await db
    .update(users)
    .set({ onboardingStep: step })
    .where(and(eq(users.id, userId), isNull(users.onboardedAt)));
};

const fixedListId = async (userId: string, slug: typeof FAVORITAS_SLUG | typeof WATCHLIST_SLUG) => {
  const fixed = await ensureDefaultLists(userId);
  return fixed.find((list) => list.slug === slug)?.id ?? null;
};

const appendToList = async (userId: string, listId: string, titleId: string) => {
  const last = await db.query.listItems.findFirst({
    where: eq(listItems.listId, listId),
    orderBy: [desc(listItems.position)],
    columns: { position: true },
  });
  const catalogId = await catalogIdOfOwnTitle(userId, titleId);
  if (!catalogId) {
    return;
  }
  await db
    .insert(listItems)
    .values({
      listId,
      catalogId,
      addedByUserId: userId,
      position: (last?.position ?? -1) + 1,
    })
    .onConflictDoNothing();
};

/**
 * Undo a pick the Bienvenida created. The client's `createdByFlow` is only a hint (FIL-I41-10):
 * the server deletes the title only while the user's Bienvenida is still open and the title has
 * no review (the flow never writes one). Anything else is the user's own data and stays.
 * Returns whether the title was deleted.
 */
const deleteFlowTitle = async (userId: string, titleId: string): Promise<boolean> => {
  const [user, title] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, userId), columns: { onboardedAt: true } }),
    db.query.titles.findFirst({
      where: and(eq(titles.id, titleId), eq(titles.userId, userId)),
      columns: { review: true },
    }),
  ]);
  if (!user || user.onboardedAt || !title || title.review) {
    return false;
  }
  await db.batch([
    deleteOwnListItemsOfTitle(userId, titleId),
    db
      .delete(titles)
      .where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.review))),
  ]);
  return true;
};

/**
 * The favourite that was replaced and stays in the account: it leaves Favoritas and loses the 5★ the
 * Bienvenida gave it (FIL-144). Same guard as above: only while the Bienvenida is open, never a
 * title with a review. `keepRating` when it is also the favourite of the year.
 */
const demoteFavorite = async (userId: string, titleId: string, favoritasId: string | null, keepRating: boolean) => {
  const [user, title] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, userId), columns: { onboardedAt: true } }),
    db.query.titles.findFirst({
      where: and(eq(titles.id, titleId), eq(titles.userId, userId)),
      columns: { review: true },
    }),
  ]);
  if (!user || user.onboardedAt || !title || title.review) {
    return;
  }
  if (!keepRating) {
    await db
      .update(titles)
      .set({ rating: null })
      .where(and(eq(titles.id, titleId), eq(titles.userId, userId), eq(titles.rating, FAVORITE_RATING)));
  }
  if (favoritasId) {
    await db
      .delete(listItems)
      .where(and(eq(listItems.listId, favoritasId), eq(listItems.catalogId, catalogIdOfTitle(titleId))));
  }
};

const ambientFor = async (posterPath: string | null | undefined) => {
  if (!posterPath) {
    return null;
  }
  try {
    return formatAmbientRgb(await sampleAmbientFromPosterPath(posterPath));
  } catch {
    return null;
  }
};

/**
 * «Tu película favorita de todos los tiempos»: watched, 5★ and in Favoritas, so the taste engine
 * gets its first anchor («Porque le diste 5★ a…»). Replacing a pick the flow created removes it;
 * one it did not (or that a reload no longer knows) stops being the favourite.
 */
export const pickAllTimeFavorite = async (
  input: TmdbPickInput,
  previous?: { titleId: string; createdByFlow: boolean; keepRating?: boolean } | null,
): Promise<PickResult> => {
  const userId = await requireUserId();
  const result = await upsertTitleFromTmdbForUser(userId, { ...input, destination: "watched" });
  if (!result.ok) {
    return result;
  }

  const favoritasId = await fixedListId(userId, FAVORITAS_SLUG);
  await db
    .update(titles)
    .set({ rating: FAVORITE_RATING })
    .where(and(eq(titles.id, result.titleId), eq(titles.userId, userId)));
  if (favoritasId) {
    await appendToList(userId, favoritasId, result.titleId);
  }

  if (previous && previous.titleId !== result.titleId) {
    const deleted = previous.createdByFlow ? await deleteFlowTitle(userId, previous.titleId) : false;
    if (!deleted) {
      await demoteFavorite(userId, previous.titleId, favoritasId, previous.keepRating === true);
    }
  }

  refreshAfterSave();
  scheduleTonightRecompute(userId);

  return {
    ok: true,
    titleId: result.titleId,
    created: result.created,
    ambient: await ambientFor(input.posterPath),
  };
};

export type YearPickChangeInput = TmdbPickInput & {
  to: YearPickState;
  titleId?: string | null;
  createdByFlow?: boolean;
};

export type YearPickOutcome = { tmdbId: number; titleId: string | null; created: boolean };

/** «Lo mejor del año»: la vi = watched (unrated); favorita = watched + 5★; none = undo what the flow did. */
export const applyYearPicks = async (changes: YearPickChangeInput[]): Promise<YearPickOutcome[]> => {
  const userId = await requireUserId();
  const outcomes: YearPickOutcome[] = [];

  for (const change of changes.slice(0, 24)) {
    if (change.to === "none") {
      let deleted = false;
      if (change.titleId) {
        deleted = change.createdByFlow ? await deleteFlowTitle(userId, change.titleId) : false;
        if (!deleted) {
          // Pre-existing title: only drop the 5★ the flow may have set; never un-watch it.
          await db
            .update(titles)
            .set({ rating: null })
            .where(and(eq(titles.id, change.titleId), eq(titles.userId, userId), eq(titles.rating, FAVORITE_RATING)));
        }
      }
      outcomes.push({ tmdbId: change.tmdbId, titleId: deleted ? null : (change.titleId ?? null), created: false });
      continue;
    }

    const result = await upsertTitleFromTmdbForUser(userId, { ...change, destination: "watched" });
    if (!result.ok) {
      outcomes.push({ tmdbId: change.tmdbId, titleId: change.titleId ?? null, created: false });
      continue;
    }
    await db
      .update(titles)
      .set({ rating: change.to === "favorite" ? FAVORITE_RATING : null })
      .where(and(eq(titles.id, result.titleId), eq(titles.userId, userId)));
    refreshAfterSave();
    outcomes.push({ tmdbId: change.tmdbId, titleId: result.titleId, created: result.created });
  }

  scheduleTonightRecompute(userId);
  return outcomes;
};

/** «¿Qué quieres ver?»: straight into Quiero ver. */
export const addWatchlistPick = async (input: TmdbPickInput): Promise<PickResult> => {
  const userId = await requireUserId();
  const result = await upsertTitleFromTmdbForUser(userId, { ...input, destination: "watchlist" });
  if (!result.ok) {
    return result;
  }
  refreshAfterSave();
  return { ok: true, titleId: result.titleId, created: result.created, ambient: null };
};

export const removeWatchlistPick = async (titleId: string, createdByFlow: boolean) => {
  const userId = await requireUserId();
  const deleted = createdByFlow ? await deleteFlowTitle(userId, titleId) : false;
  if (!deleted) {
    const watchlistId = await fixedListId(userId, WATCHLIST_SLUG);
    if (watchlistId) {
      await db
        .delete(listItems)
        .where(and(eq(listItems.listId, watchlistId), eq(listItems.catalogId, catalogIdOfTitle(titleId))));
    }
  }
  refreshAfterSave();
  scheduleTonightRecompute(userId);
};

/**
 * Popular titles on the platforms the user just picked, minus what they already have. With no
 * platforms, `popularFallback` (the «Elige 3» step) widens it to what is popular in MX.
 */
export const getOnboardingSuggestions = async (
  excludeTmdbIds: number[],
  options: { popularFallback?: boolean } = {},
): Promise<SuggestionItem[]> => {
  const userId = await requireUserId();
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { streamingPlatforms: true },
  });
  const platforms = parseStoredStreamingPlatforms(user?.streamingPlatforms);
  if (platforms.length === 0 && !options.popularFallback) {
    return [];
  }
  const [suggestions, library, neverList] = await Promise.all([
    getPlatformSuggestions(platforms),
    getOnboardingLibrary(userId),
    readNeverList(userId),
  ]);
  const exclude = new Set([...excludeTmdbIds, ...library.map((entry) => entry.tmdbId)]);
  // What they just marked in «¿Qué no ves nunca?» is not offered one step later (FIL-152).
  return suggestions.filter(
    (item) =>
      !exclude.has(item.tmdbId) &&
      !isNeverShown(neverList, { ...item, genres: item.genreIds.map((id) => ({ id })), keywords: [] }),
  );
};

export const getOnboardingLibraryForUser = async () => {
  const userId = await requireUserId();
  return getOnboardingLibrary(userId);
};

/**
 * Titles just added to Quiero ver are enriched after the response (`after()`), but Hoy needs
 * providers and runtime to rank them. Fill the gaps inline, bounded, before computing.
 */
const enrichQueueInline = async (userId: string) => {
  // The gaps live on the shared catalog row; filling them helps every user who has the film.
  const queued = await db
    .select({
      id: catalog.id,
      tmdbId: catalog.tmdbId,
      kind: catalog.kind,
      name: catalog.name,
      runtimeMinutes: catalog.runtimeMinutes,
      watchProvidersMx: catalog.watchProvidersMx,
    })
    .from(listItems)
    .innerJoin(lists, eq(lists.id, listItems.listId))
    .innerJoin(catalog, eq(catalog.id, listItems.catalogId))
    .leftJoin(titles, and(eq(titles.catalogId, listItems.catalogId), eq(titles.userId, userId)))
    .where(and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG), isNull(titles.watchedAt)))
    .orderBy(asc(listItems.position));
  const pending = queued
    .filter(
      (film) => film.runtimeMinutes == null || !parseStoredWatchProviders(film.watchProvidersMx),
    )
    .slice(0, 12);

  if (pending.length === 0) {
    return;
  }

  await withTimeout(
    runPool(pending, 4, async (film) => {
      const tasks: Promise<unknown>[] = [];
      if (!parseStoredWatchProviders(film.watchProvidersMx)) {
        tasks.push(refreshWatchProvidersMx(film.id, film.tmdbId, film.kind).catch(() => null));
      }
      if (film.runtimeMinutes == null) {
        tasks.push(
          resolveTitleMetadata(film.tmdbId, film.kind)
            .then((resolved) => {
              // Shared row: only write what came back, and keep an existing poster.
              const patch = catalogEnrichmentPatch(resolved);
              delete patch.name;
              delete patch.originalName;
              delete patch.year;
              if (Object.keys(patch).length === 0) {
                return null;
              }
              return db
                .update(catalog)
                .set({
                  ...patch,
                  ...(patch.posterPath
                    ? { posterPath: sql`COALESCE(${catalog.posterPath}, ${patch.posterPath})` }
                    : {}),
                })
                .where(eq(catalog.id, film.id));
            })
            .catch(() => null),
        );
      }
      await Promise.all(tasks);
    }),
    PAYOFF_ENRICH_TIMEOUT_MS,
    undefined,
  );
};

/** «Tu primera noche»: compute Hoy right now and return the top card for the visitor's clock. */
export const loadOnboardingPayoff = async (nowIso: string): Promise<PayoffPayload> => {
  const userId = await requireUserId();
  const now = Number.isNaN(Date.parse(nowIso)) ? new Date() : new Date(nowIso);
  await enrichQueueInline(userId);
  try {
    await computeTonightForUser(userId, now);
  } catch {
    // getTonightDecks recomputes lazily when the store is stale or empty.
  }
  const decks = await getTonightDecks(userId, now);
  const card = pickPayoffCard(decks, now);
  if (card) {
    return { kind: "card", card, queueSize: decks.queueSize };
  }
  return { kind: "empty", empty: payoffEmptyKind(decks), queueSize: decks.queueSize };
};

export type FinishOnboardingResult = { ok: true } | { ok: false; reason: "needs-titles"; titleCount: number };

const countUserTitles = async (userId: string) => {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(titles)
    .where(eq(titles.userId, userId));
  return row?.count ?? 0;
};

/**
 * Finish or skip: lift the gate in the DB and re-mint the cookie. Idempotent. A first finish
 * needs three titles in the account (FIL-I11); an account that already finished (cookie resync)
 * always goes through.
 */
export const finishOnboarding = async (): Promise<FinishOnboardingResult> => {
  const userId = await requireUserId();
  const current = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { onboardedAt: true },
  });
  if (current && !current.onboardedAt) {
    const titleCount = await countUserTitles(userId);
    if (needsQuickPicks(titleCount)) {
      return { ok: false, reason: "needs-titles", titleCount };
    }
    // FIL-26: the first pool is built now, not at the nightly cron (no-op if the payoff already asked).
    await refillRecosIfThin(userId, 0).catch(() => false);
  }
  const [user] = await db
    .update(users)
    .set({ onboardedAt: sql`COALESCE(${users.onboardedAt}, now())`, onboardingStep: null })
    .where(eq(users.id, userId))
    .returning({ id: users.id, email: users.email, name: users.name });
  if (user) {
    await refreshSessionUser(user, { onboarded: true });
  }
  refreshAfterSave();
  return { ok: true };
};
