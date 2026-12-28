"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { clearOpenedFichas, forgetOpenedFicha, restoreOpenedFichas } from "@/app/actions/history-fichas";
import { PosterImage } from "@/components/PosterImage";
import { ARRIVAL_POSTER } from "@/components/tmdb-search/BuscarStartExtras";
import { captionClass, rowActionClass, rowTitleClass, smallDiscClass, subcaptionClass } from "@/components/tmdb-search/estilos";
import { actionErrorMessage } from "@/lib/action-answer";
import type { RecentFicha } from "@/lib/history/types";
import { cn } from "@/lib/cn";
import { staggerStyle } from "@/lib/motion";
import { relativeTimeEs } from "@/lib/relative-time";
import { parseSearchKind } from "@/lib/search-session";
import { previewFichaHref } from "@/lib/title-preview";
import { showToast } from "@/lib/toast";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";

const fichaKey = (ficha: Pick<RecentFicha, "kind" | "tmdbId">) => `${ficha.kind}:${ficha.tmdbId}`;
const byNewest = (a: RecentFicha, b: RecentFicha) => b.openedAt.localeCompare(a.openedAt);
const LONG_PRESS_MS = 450;

/** These saves can also answer «no» without failing on the way: that is a failure too. */
const saved = async <T extends { ok: boolean }>(ask: Promise<T>): Promise<T> => {
  const answer = await ask;
  if (!answer.ok) {
    throw new Error("Intenta de nuevo.");
  }
  return answer;
};

/** Películas and Series narrow the row (the chip lives in `?tipo=`, kept by replaceState). */
const ofKind = (fichas: RecentFicha[], tipo: string | null) => {
  const kind = parseSearchKind(tipo ?? undefined);
  return kind === "ALL" ? fichas : fichas.filter((ficha) => ficha.kind === kind);
};

/**
 * «Abriste hace poco» (FIL-I81-2): the last 15 fichas opened, newest first, with when. A tap opens
 * the ficha (a title in the library lands on its own ficha). The ✕ shows on hover, on focus, or
 * after a long press on a phone; it and «Borrar» both offer «Deshacer».
 */
export const OpenedFichasRow = ({ fichas }: { fichas: RecentFicha[] }) => {
  const searchParams = useSearchParams();
  const [shown, setShown] = useState(fichas);
  const [source, setSource] = useState(fichas);
  if (source !== fichas) {
    setSource(fichas);
    setShown(fichas);
  }
  const [armed, setArmed] = useState<string | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swallowClick = useRef(false);

  const visible = ofKind(shown, searchParams.get("tipo"));
  if (visible.length === 0) {
    return null;
  }

  const showAgain = (back: RecentFicha[]) =>
    setShown((current) => {
      const present = new Set(current.map(fichaKey));
      return [...current, ...back.filter((ficha) => !present.has(fichaKey(ficha)))].sort(byNewest);
    });

  const putBack = (back: RecentFicha[]) => {
    showAgain(back);
    void saved(restoreOpenedFichas(back)).catch((caught) => {
      const gone = new Set(back.map(fichaKey));
      setShown((current) => current.filter((ficha) => !gone.has(fichaKey(ficha))));
      showActionError({ title: TOAST_COPY.couldNotUndo, description: actionErrorMessage(caught) });
    });
  };

  const stillThere = (back: RecentFicha[], caught: unknown) => {
    showAgain(back);
    showActionError({ title: TOAST_COPY.couldNotRemove, description: actionErrorMessage(caught) });
  };

  const forget = (ficha: RecentFicha) => {
    setArmed(null);
    setShown((current) => current.filter((other) => fichaKey(other) !== fichaKey(ficha)));
    void saved(forgetOpenedFicha({ kind: ficha.kind, tmdbId: ficha.tmdbId })).then(
      () =>
        showToast({
          key: "historial-fichas",
          title: "Quitada de «Abriste hace poco»",
          description: ficha.name,
          poster: tmdbPosterUrl(ficha.posterPath, "w185") ?? undefined,
          action: { label: "Deshacer", onClick: () => putBack([ficha]) },
        }),
      (caught) => stillThere([ficha], caught),
    );
  };

  const clearAll = async () => {
    const before = shown;
    setArmed(null);
    setShown([]);
    const result = await saved(clearOpenedFichas()).catch((caught: unknown) => {
      stillThere(before, caught);
      return null;
    });
    if (!result) {
      return;
    }
    const removed = result.removed.length > 0 ? result.removed : before;
    showToast({
      key: "historial-fichas",
      title: "Borraste «Abriste hace poco»",
      action: { label: "Deshacer", onClick: () => putBack(removed) },
    });
  };

  const cancelPress = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  const startPress = (key: string) => (event: PointerEvent) => {
    if (event.pointerType === "mouse") {
      return;
    }
    cancelPress();
    // A new finger: a hold that ended without a click (iPhone) leaves nothing to swallow.
    swallowClick.current = false;
    pressTimer.current = setTimeout(() => {
      swallowClick.current = true;
      setArmed(key);
    }, LONG_PRESS_MS);
  };

  const onOpen = (key: string) => (event: MouseEvent) => {
    // A long press shows the ✕ instead of opening, and lifting the finger leaves it there.
    if (swallowClick.current) {
      event.preventDefault();
      swallowClick.current = false;
      return;
    }
    // A later tap on an armed poster hides it again.
    if (armed === key) {
      event.preventDefault();
      setArmed(null);
    }
  };

  return (
    <section data-history="fichas" id="buscar-historial-fichas" aria-labelledby="buscar-historial-fichas-titulo" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 id="buscar-historial-fichas-titulo" className={rowTitleClass}>
          Abriste hace poco
        </h2>
        <button
          type="button"
          onClick={clearAll}
          className={rowActionClass}
        >
          Borrar
        </button>
      </div>
      <ul className="rail rail-fade -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {visible.map((ficha, index) => {
          const key = fichaKey(ficha);
          const isArmed = armed === key;
          return (
            <li key={key} className="group/ficha person-card-in relative w-[6.25rem] shrink-0" style={staggerStyle(index)}>
              <Link
                href={previewFichaHref(ficha.kind, ficha.tmdbId)}
                onClick={onOpen(key)}
                onPointerDown={startPress(key)}
                onPointerUp={cancelPress}
                onPointerLeave={cancelPress}
                onPointerCancel={cancelPress}
                onContextMenu={(event) => event.preventDefault()}
                className={cn("group press-scale flex select-none flex-col gap-2 rounded-2xl p-1 text-left [-webkit-touch-callout:none]", focusRing)}
              >
                <span className="relative block overflow-hidden rounded-xl ring-1 ring-white/10">
                  <PosterImage name={ficha.name} posterPath={ficha.posterPath} sizes={ARRIVAL_POSTER.sizes} tmdbSize={ARRIVAL_POSTER.tmdbSize} className="rounded-xl" />
                </span>
                <span className={captionClass}>{ficha.name}</span>
                <span className={cn(subcaptionClass, "whitespace-normal")} suppressHydrationWarning>
                  {relativeTimeEs(ficha.openedAt)}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => forget(ficha)}
                aria-label={`Quitar ${ficha.name} de «Abriste hace poco»`}
                className={cn(
                  "absolute right-0 top-0 flex size-11 items-center justify-center rounded-full",
                  "transition-[opacity,transform] duration-[var(--duration-hover)] ease-[var(--ease-out)]",
                  isArmed
                    ? "scale-100 opacity-100"
                    : "pointer-events-none scale-90 opacity-0 group-hover/ficha:pointer-events-auto group-hover/ficha:scale-100 group-hover/ficha:opacity-100 focus-visible:pointer-events-auto focus-visible:scale-100 focus-visible:opacity-100",
                  focusRing,
                )}
              >
                <span className={cn(smallDiscClass, "size-8")}>
                  <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
