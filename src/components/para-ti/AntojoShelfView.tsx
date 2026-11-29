"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  dismissParaTi,
  dismissParaTiWithWhy,
  undoDismissParaTi,
  undoDismissParaTiWithWhy,
  undoSaveParaTi,
  type DismissWhy,
} from "@/app/actions/para-ti";
import { quickRateWatched } from "@/app/actions/watchlist";
import { WhyChips } from "@/components/para-ti/WhyChips";
import { useMazoMemory } from "@/components/para-ti/useMazoMemory";
import { addTitleFromTmdb } from "@/app/actions/titles";
import { pinTonightFromSearch } from "@/app/actions/tonight";
import { CenterCard } from "@/components/para-ti/CenterCard";
import { ParaTiShelf } from "@/components/para-ti/ParaTiShelf";
import { cn } from "@/lib/cn";
import { pulseNav } from "@/lib/fly-to-nav";
import type { AntojoId } from "@/lib/para-ti/antojos";
import type { ParaTiTitle } from "@/lib/para-ti/rank";
import { ROOMS } from "@/lib/para-ti/rooms";
import { WHY_WAIT_MS } from "@/lib/para-ti/memory";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY, toastPoster } from "@/lib/toast-alerts";
import { PARA_TI_SLUG } from "@/lib/tonight/select";
import { TONIGHT_LENS_PARAM } from "@/lib/tonight/serve";
import { focusRing } from "@/lib/ui";

/** Hoy with the pinned title first («Ver esta noche» from Buscar opens the same place). */
const TONIGHT_PIN_HREF = `/?${TONIGHT_LENS_PARAM}=${PARA_TI_SLUG}`;

const tmdbInput = (title: ParaTiTitle) => ({
  tmdbId: title.tmdbId,
  kind: title.kind,
  name: title.name,
  originalName: null,
  year: title.year,
  posterPath: title.posterPath,
});

/**
 * The three actions on a Para ti title (FIL-I60-6; a hook since FIL-I61-2):
 * «Guardar» (Quiero ver), «Esta noche» (first in Hoy) and «No me interesa». Each takes the title
 * off the screen at once; a failure puts it back and says why; «Deshacer» undoes it.
 */
export const useParaTiActions = (titles: ParaTiTitle[], antojo: AntojoId) => {
  const router = useRouter();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = useState<string | null>(null);
  /** A title that just came back (failure or «Deshacer») is centred again on the shelf. */
  const [centerOn, setCenterOn] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const shown = titles.filter((title) => !hidden.has(title.catalogId));

  const hide = (id: string) => setHidden((current) => new Set(current).add(id));
  const unhide = (id: string) => {
    setCenterOn(id);
    setHidden((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  };

  const run = (title: ParaTiTitle, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(title.catalogId);
    hide(title.catalogId);
    startTransition(async () => {
      try {
        await work();
      } finally {
        setBusy(null);
      }
    });
  };

  const fail = (title: ParaTiTitle, heading: string, error: unknown) => {
    unhide(title.catalogId);
    showActionError({
      title: heading,
      description: typeof error === "string" ? error : TOAST_COPY.connectionLostDetail,
      poster: toastPoster(title.posterPath),
    });
  };

  const undoFailed = (title: ParaTiTitle) => {
    hide(title.catalogId);
    showActionError({ title: TOAST_COPY.couldNotUndo, description: TOAST_COPY.retryHint, poster: toastPoster(title.posterPath) });
  };

  const save = (title: ParaTiTitle) =>
    run(title, async () => {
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
              unhide(title.catalogId);
              try {
                const undone = await undoSaveParaTi(outcome.titleId, outcome.created);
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
    });

  const tonight = (title: ParaTiTitle) =>
    run(title, async () => {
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
    });

  const dismiss = (title: ParaTiTitle) =>
    run(title, async () => {
      try {
        const outcome = await dismissParaTi(title.catalogId);
        if (!outcome.ok) return fail(title, TOAST_COPY.couldNotSave, outcome.error);
        showToast({
          title: TOAST_COPY.neverSuggest,
          description: title.name,
          poster: toastPoster(title.posterPath),
          action: {
            label: "Deshacer",
            onClick: async () => {
              unhide(title.catalogId);
              try {
                const undone = await undoDismissParaTi(title.catalogId);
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
    });

  /**
   * The why after «No me interesa» (FIL-I64-6). Each choice takes the card off at once and shows
   * «Listo» with «Deshacer»; «Ya la vi» also asks «Me gustó / No tanto» in the same toast.
   */
  const why = (title: ParaTiTitle, choice: DismissWhy) =>
    run(title, async () => {
      const input = {
        catalogId: title.catalogId,
        why: choice,
        antojo,
        vein: title.vein ?? null,
        never: choice === "never" && title.neverChip ? { type: title.neverChip.type, value: title.neverChip.value } : null,
        film: choice === "seen" ? { ...tmdbInput(title), posterPath: title.posterPath } : null,
      };
      try {
        const outcome = await dismissParaTiWithWhy(input);
        if (!outcome.ok) return fail(title, TOAST_COPY.couldNotSave, outcome.error);
        const undo = async () => {
          unhide(title.catalogId);
          try {
            const undone = await undoDismissParaTiWithWhy({ ...input, titleId: outcome.titleId, created: outcome.created });
            if (!undone.ok) undoFailed(title);
          } catch {
            undoFailed(title);
          }
        };
        showToast({
          title: choice === "seen" ? "Listo: la marcamos como vista" : "Listo",
          description:
            choice === "never" && title.neverChip
              ? `${title.neverChip.label.replace(/^No veo/, "Ya no verás")}`
              : choice === "today"
                ? `${title.name} vuelve en dos semanas`
                : title.name,
          poster: toastPoster(title.posterPath),
          ...(choice === "seen" && outcome.titleId
            ? {
                choices: (["liked", "meh"] as const).map((answer) => ({
                  label: answer === "liked" ? "Me gustó" : "No tanto",
                  onChoose: () => {
                    void quickRateWatched(outcome.titleId!, answer).catch(() => null);
                  },
                })),
              }
            : {}),
          action: { label: "Deshacer", onClick: undo },
        });
      } catch (error) {
        fail(title, TOAST_COPY.couldNotSave, error);
      }
    });

  return { shown, busy, centerOn, save, tonight, dismiss, why };
};

/** An antojo's 3D shelf (the mazo) with the centred title's card and its actions: the only view of an antojo (FIL-52). */
export const AntojoShelfView = ({
  titles,
  antojo,
  label,
  memoryKey,
}: {
  titles: ParaTiTitle[];
  antojo: AntojoId;
  label: string;
  memoryKey: string;
}) => {
  const { shown, busy, centerOn, save, tonight, dismiss, why } = useParaTiActions(titles, antojo);
  const memory = useMazoMemory(antojo, shown);
  // «No me interesa» first asks why (FIL-I64-6); no answer within WHY_WAIT_MS, or a scroll, is today's dismissal.
  const [asking, setAsking] = useState<ParaTiTitle | null>(null);
  const askingRef = useRef<ParaTiTitle | null>(null);
  const timer = useRef(0);
  const settleAsking = (choice: DismissWhy | null) => {
    const title = askingRef.current;
    window.clearTimeout(timer.current);
    askingRef.current = null;
    setAsking(null);
    if (!title) return;
    memory.acted(title.catalogId);
    if (choice) why(title, choice);
    else dismiss(title);
  };
  const ask = (title: ParaTiTitle) => {
    window.clearTimeout(timer.current);
    askingRef.current = title;
    setAsking(title);
    timer.current = window.setTimeout(() => settleAsking(null), WHY_WAIT_MS);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (shown.length === 0) {
    return (
      <div className="para-ti-empty" role="status">
        <p className="font-serif text-2xl text-paper">Ya no queda nada aquí</p>
        <p className="mt-2 text-sm text-fog">Prueba otro antojo o quita filtros.</p>
      </div>
    );
  }

  return (
    <ParaTiShelf
      titles={shown}
      label={label}
      memoryKey={memoryKey}
      lean={ROOMS[antojo].motion.lean}
      centerOn={centerOn}
      renderCenter={(title) => (
        <CenterCard title={title}>
          <CenterWatch
            title={title}
            onCenter={(centred) => {
              memory.centred(centred);
              // A scroll while asking: the asked card gets today's dismissal.
              if (askingRef.current && askingRef.current.catalogId !== centred.catalogId) settleAsking(null);
            }}
          />
          {asking?.catalogId === title.catalogId ? (
            <WhyChips title={title} onChoose={(choice) => settleAsking(choice)} />
          ) : (
          <div className="para-ti-actions" role="group" aria-label={`Acciones para ${title.name}`}>
            <button
              type="button"
              onClick={() => {
                memory.acted(title.catalogId, true);
                save(title);
              }}
              disabled={busy != null}
              className={cn("para-ti-action is-primary", focusRing)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden="true" className="size-[18px]">
                <path strokeLinejoin="round" d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.6L6 20V5.5a1 1 0 0 1 1-1Z" />
              </svg>
              Guardar
            </button>
            <button
              type="button"
              onClick={() => {
                memory.acted(title.catalogId, true);
                tonight(title);
              }}
              disabled={busy != null}
              className={cn("para-ti-action", focusRing)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden="true" className="size-[18px]">
                <path strokeLinejoin="round" d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
              </svg>
              Esta noche
            </button>
            <button
              type="button"
              onClick={() => ask(title)}
              disabled={busy != null}
              aria-label="No me interesa"
              title="No me interesa"
              className={cn("para-ti-action is-quiet is-icon", focusRing)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" aria-hidden="true" className="size-[18px]">
                <path d="m7 7 10 10M17 7 7 17" />
              </svg>
            </button>
          </div>
          )}
        </CenterCard>
      )}
    />
  );
};

/** Tells the view which title is centred, once per change. */
const CenterWatch = ({ title, onCenter }: { title: ParaTiTitle; onCenter: (title: ParaTiTitle) => void }) => {
  const latest = useRef(onCenter);
  useEffect(() => {
    latest.current = onCenter;
  });
  useEffect(() => {
    latest.current(title);
  }, [title]);
  return null;
};
