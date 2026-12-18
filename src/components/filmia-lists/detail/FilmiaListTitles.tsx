"use client";

import { useState, useTransition } from "react";
import { addFilmiaListToWatchlist } from "@/app/listas/filmia/[slug]/actions";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { FilmiaListTitle } from "@/lib/filmia-lists/read";
import { buttonClass } from "@/lib/ui";

const whereTone: Record<string, string> = {
  mine: "border-accent/50 text-paper",
  included: "border-white/15 text-paper",
  rent: "border-amber-300/40 text-amber-100",
  none: "border-white/10 text-faint",
};

/**
 * FIL-I82-2 · the titles of a Filmia list: where to watch each in Mexico (rent or buy marked,
 * «No disponible en México» when there is no way), «Ya la viste», and add one or all to Quiero ver.
 */
export const FilmiaListTitles = ({ slug, items }: { slug: string; items: FilmiaListTitle[] }) => {
  const [queued, setQueued] = useState(() => new Set(items.filter((item) => item.queued).map((item) => item.catalogId)));
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const addable = items.filter((item) => !item.seen && !queued.has(item.catalogId));

  const add = (catalogId?: string) => {
    setBusy(catalogId ?? "all");
    setMessage(null);
    startTransition(async () => {
      const result = await addFilmiaListToWatchlist(slug, catalogId);
      setBusy(null);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      const done = catalogId ? [catalogId] : addable.map((item) => item.catalogId);
      setQueued((current) => new Set([...current, ...done]));
      setMessage(
        catalogId
          ? "Agregada a Quiero ver."
          : result.added === 1
            ? "Sumamos 1 título a Quiero ver."
            : `Sumamos ${result.added} títulos a Quiero ver.`,
      );
    });
  };

  return (
    <section className="space-y-4" data-part="filmia-list-titles">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => add()}
          disabled={addable.length === 0 || busy !== null}
          className={buttonClass({ variant: "primary", pending: busy === "all" })}
        >
          {addable.length === 0 ? "Todas en Quiero ver" : "Todas a Quiero ver"}
        </button>
        <p role="status" aria-live="polite" className="text-sm text-fog">
          {message}
        </p>
      </div>
      <ol className="divide-y divide-white/[0.06]">
        {items.map((item, index) => {
          const inQueue = queued.has(item.catalogId);
          return (
            <li key={item.catalogId} className="flex items-center gap-4 py-3">
              <span className="w-5 shrink-0 text-right text-sm tabular-nums text-faint">{index + 1}</span>
              <span className="relative h-[84px] w-14 shrink-0 overflow-hidden rounded-lg bg-well">
                <PosterImage name={item.name} posterPath={item.posterPath} sizes="56px" className="h-full rounded-none" ratio="fill" />
              </span>
              <span className="min-w-0 flex-1 space-y-1.5">
                <span className="block truncate text-paper">
                  {item.name}
                  {item.year ? <span className="text-fog"> · {item.year}</span> : null}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-xs">
                  {item.where ? (
                    <span className={cn("rounded-full border px-2 py-0.5", whereTone[item.where.kind])}>
                      {item.where.kind === "mine" ? `En tu ${item.where.label}` : item.where.label}
                    </span>
                  ) : null}
                  {item.seen ? <span className="rounded-full bg-white/10 px-2 py-0.5 text-paper">Ya la viste</span> : null}
                </span>
              </span>
              {item.seen ? null : inQueue ? (
                <span className="shrink-0 text-sm text-fog">En Quiero ver</span>
              ) : (
                <button
                  type="button"
                  onClick={() => add(item.catalogId)}
                  disabled={busy !== null}
                  aria-label={`Agregar ${item.name} a Quiero ver`}
                  className={buttonClass({ variant: "secondary", size: "sm", pending: busy === item.catalogId, className: "shrink-0" })}
                >
                  Agregar
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
};
