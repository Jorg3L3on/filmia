"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { dismissFromSesion, seenFromSesion, undoDismissFromSesion, undoSaveFromSesion, undoSeenFromSesion } from "@/app/actions/sesion";
import { addTitleFromTmdb } from "@/app/actions/titles";
import { pinTonightFromSearch } from "@/app/actions/tonight";
import { pulseNav } from "@/lib/fly-to-nav";
import { PLATFORM_SEARCH_URL } from "@/lib/provider-links";
import type { ShelfTitle } from "@/lib/sesion/titles";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY, toastPoster } from "@/lib/toast-alerts";
import { PARA_TI_SLUG } from "@/lib/tonight/select";
import { TONIGHT_LENS_PARAM } from "@/lib/tonight/serve";
import type { Sesion } from "@/components/para-ti/sesion/useSesion";

const TONIGHT_PIN_HREF = `/?${TONIGHT_LENS_PARAM}=${PARA_TI_SLUG}`;

const tmdbInput = (title: ShelfTitle) => ({
  tmdbId: title.tmdbId,
  kind: title.kind,
  name: title.name,
  originalName: null,
  year: title.year,
  posterPath: title.posterPath,
});

/** Where «Abrir en …» goes: the service's own search for the title (opens its app on a phone). */
export const platformHref = (title: ShelfTitle) => {
  const build = title.platform ? PLATFORM_SEARCH_URL[title.platform] : null;
  return build ? build(encodeURIComponent(title.name)) : null;
};

/**
 * FIL-I65-5 · Decidir's actions on a title. Each takes it out of the session at once (it leaves the
 * candidates in the browser), says so in a toast with «Deshacer», and puts it back on a failure.
 */
/** What the actions need from the page: take a title out, put it back, log what happened. */
export type DecisionHost = Pick<Sesion, "restore" | "remove" | "log" | "positionOf">;

export const useDecision = (sesion: DecisionHost) => {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const fail = (title: ShelfTitle, heading: string, error: unknown) => {
    sesion.restore(title.catalogId);
    showActionError({ title: heading, description: typeof error === "string" ? error : TOAST_COPY.connectionLostDetail, poster: toastPoster(title.posterPath) });
  };
  const undoFailed = (title: ShelfTitle) => {
    sesion.remove(title.catalogId);
    showActionError({ title: TOAST_COPY.couldNotUndo, description: TOAST_COPY.retryHint, poster: toastPoster(title.posterPath) });
  };

  const run = (title: ShelfTitle, work: () => Promise<void>, after?: () => void) => {
    if (busy) return;
    setBusy(title.catalogId);
    sesion.log({ kind: "chosen", key: title.catalogId, position: sesion.positionOf(title.catalogId) });
    sesion.remove(title.catalogId);
    after?.();
    startTransition(async () => {
      try {
        await work();
      } finally {
        setBusy(null);
      }
    });
  };

  const save = (title: ShelfTitle, after?: () => void) =>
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
                sesion.restore(title.catalogId);
                try {
                  const undone = await undoSaveFromSesion(outcome.titleId, outcome.created);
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

  const tonight = (title: ShelfTitle, after?: () => void) =>
    run(
      title,
      async () => {
        try {
          const outcome = await pinTonightFromSearch(tmdbInput(title));
          if (!outcome.ok) return fail(title, TOAST_COPY.couldNotReserve, outcome.error);
          pulseNav("today");
          showToast({
            title: TOAST_COPY.reservedTonight,
            description: title.name,
            poster: toastPoster(title.posterPath),
            action: { label: "Ver en Hoy", onClick: () => router.push(TONIGHT_PIN_HREF) },
          });
        } catch (error) {
          fail(title, TOAST_COPY.couldNotReserve, error);
        }
      },
      after,
    );

  const seen = (title: ShelfTitle, after?: () => void) =>
    run(
      title,
      async () => {
        try {
          const outcome = await seenFromSesion(title.catalogId);
          if (!outcome.ok) return fail(title, TOAST_COPY.couldNotSave, outcome.error);
          showToast({
            title: "Listo: la marcamos como vista",
            description: title.name,
            poster: toastPoster(title.posterPath),
            action: {
              label: "Deshacer",
              onClick: async () => {
                sesion.restore(title.catalogId);
                try {
                  const undone = await undoSeenFromSesion(outcome.titleId, outcome.created);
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

  const dismiss = (title: ShelfTitle, after?: () => void) =>
    run(
      title,
      async () => {
        try {
          const outcome = await dismissFromSesion(title.catalogId);
          if (!outcome.ok) return fail(title, TOAST_COPY.couldNotSave, outcome.error);
          showToast({
            title: TOAST_COPY.neverSuggest,
            description: title.name,
            poster: toastPoster(title.posterPath),
            action: {
              label: "Deshacer",
              onClick: async () => {
                sesion.restore(title.catalogId);
                try {
                  const undone = await undoDismissFromSesion(title.catalogId);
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

  const opened = (title: ShelfTitle) => sesion.log({ kind: "opened_platform", key: title.catalogId, position: sesion.positionOf(title.catalogId) });

  return { busy, save, tonight, seen, dismiss, opened };
};
