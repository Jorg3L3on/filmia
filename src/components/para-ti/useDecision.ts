"use client";

import { useState, useTransition } from "react";
import {
  dismissFromParaTi,
  seenFromParaTi,
  tonightFromParaTi,
  undoDismissFromParaTi,
  undoSaveFromParaTi,
  undoSeenFromParaTi,
  undoTonightFromParaTi,
} from "@/app/actions/para-ti";
import { addTitleFromTmdb } from "@/app/actions/titles";
import { pulseNav } from "@/lib/fly-to-nav";
import type { TitleKind } from "@/db/enums";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY, toastPoster } from "@/lib/toast-alerts";

const tmdbInput = (title: DecisionTitle) => ({
  tmdbId: title.tmdbId,
  kind: title.kind,
  name: title.name,
  originalName: null,
  year: title.year,
  posterPath: title.posterPath,
});

/** A title as the actions need it; `catalogId` is its Para ti key (`M603`). */
export type DecisionTitle = { catalogId: string; tmdbId: number; kind: TitleKind; name: string; year: number | null; posterPath: string | null };

/** What the actions need from the page: take a title out and put it back. */
export type DecisionHost = { remove: (key: string) => void; restore: (key: string) => void };

/**
 * Para ti's actions on a card (FIL-I65-5, kept for FIL-I66 and FIL-128). Each takes it off the
 * deck at once, says so in a toast with «Deshacer», and puts it back on a failure. A title waits only
 * for its own save: deciding on the next card never waits for the one before.
 */

export const useDecision = (host: DecisionHost) => {
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [, startTransition] = useTransition();

  const fail = (title: DecisionTitle, heading: string, error: unknown) => {
    host.restore(title.catalogId);
    showActionError({ title: heading, description: typeof error === "string" ? error : TOAST_COPY.connectionLostDetail, poster: toastPoster(title.posterPath) });
  };
  const undoFailed = (title: DecisionTitle) => {
    host.remove(title.catalogId);
    showActionError({ title: TOAST_COPY.couldNotUndo, description: TOAST_COPY.retryHint, poster: toastPoster(title.posterPath) });
  };

  const run = (title: DecisionTitle, work: () => Promise<void>, after?: () => void) => {
    const key = title.catalogId;
    if (saving.has(key)) return;
    setSaving((before) => new Set(before).add(key));
    host.remove(title.catalogId);
    after?.();
    startTransition(async () => {
      try {
        await work();
      } finally {
        setSaving((before) => {
          const next = new Set(before);
          next.delete(key);
          return next;
        });
      }
    });
  };

  const save = (title: DecisionTitle, after?: () => void) =>
    run(
      title,
      async () => {
        try {
          const outcome = await addTitleFromTmdb({ ...tmdbInput(title), destination: "watchlist", addToWatchlist: true });
          if (!outcome.ok) return fail(title, TOAST_COPY.couldNotSave, outcome.error);
          pulseNav("lists");
          showToast({
            title: TOAST_COPY.addedWatchlist,
            description: title.name,
            poster: toastPoster(title.posterPath),
            action: {
              label: "Deshacer",
              onClick: async () => {
                host.restore(title.catalogId);
                try {
                  const undone = await undoSaveFromParaTi(outcome.titleId, outcome.created);
                  if (!undone.ok) undoFailed(title);
                } catch {
                  undoFailed(title);
                }
              },
            },
          });
        } catch (error) {
          fail(title, TOAST_COPY.couldNotSave, error);
        }
      },
      after,
    );

  const tonight = (title: DecisionTitle, after?: () => void) =>
    run(
      title,
      async () => {
        try {
          const outcome = await tonightFromParaTi(title.catalogId);
          if (!outcome.ok) return fail(title, TOAST_COPY.couldNotReserve, outcome.error);
          pulseNav("today");
          showToast({
            title: TOAST_COPY.reservedTonight,
            description: title.name,
            poster: toastPoster(title.posterPath),
            action: {
              label: "Deshacer",
              onClick: async () => {
                host.restore(title.catalogId);
                try {
                  const undone = await undoTonightFromParaTi(outcome.titleId, outcome.created, outcome.queued);
                  if (!undone.ok) undoFailed(title);
                } catch {
                  undoFailed(title);
                }
              },
            },
          });
        } catch (error) {
          fail(title, TOAST_COPY.couldNotReserve, error);
        }
      },
      after,
    );

  const seen = (title: DecisionTitle, after?: () => void) =>
    run(
      title,
      async () => {
        try {
          const outcome = await seenFromParaTi(title.catalogId);
          if (!outcome.ok) return fail(title, TOAST_COPY.couldNotSave, outcome.error);
          showToast({
            title: "Listo: la marcamos como vista",
            description: title.name,
            poster: toastPoster(title.posterPath),
            action: {
              label: "Deshacer",
              onClick: async () => {
                host.restore(title.catalogId);
                try {
                  const undone = await undoSeenFromParaTi(outcome.titleId, outcome.created);
                  if (!undone.ok) undoFailed(title);
                } catch {
                  undoFailed(title);
                }
              },
            },
          });
        } catch (error) {
          fail(title, TOAST_COPY.couldNotSave, error);
        }
      },
      after,
    );

  const dismiss = (title: DecisionTitle, after?: () => void) =>
    run(
      title,
      async () => {
        try {
          const outcome = await dismissFromParaTi(title.catalogId);
          if (!outcome.ok) return fail(title, TOAST_COPY.couldNotSave, outcome.error);
          showToast({
            title: TOAST_COPY.neverSuggest,
            description: title.name,
            poster: toastPoster(title.posterPath),
            action: {
              label: "Deshacer",
              onClick: async () => {
                host.restore(title.catalogId);
                try {
                  const undone = await undoDismissFromParaTi(title.catalogId);
                  if (!undone.ok) undoFailed(title);
                } catch {
                  undoFailed(title);
                }
              },
            },
          });
        } catch (error) {
          fail(title, TOAST_COPY.couldNotSave, error);
        }
      },
      after,
    );

  return { isBusy: (key: string) => saving.has(key), save, tonight, seen, dismiss };
};
