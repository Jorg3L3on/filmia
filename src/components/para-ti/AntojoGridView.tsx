"use client";

import { useState } from "react";
import { useParaTiActions } from "@/components/para-ti/AntojoShelfView";
import { ParaTiPoster } from "@/components/para-ti/ParaTiPoster";
import { cn } from "@/lib/cn";
import type { ParaTiTitle } from "@/lib/para-ti/rank";
import { focusRing } from "@/lib/ui";

/** Titles per page of the grid; «Ver más» adds the next page. */
export const GRID_PAGE = 30;

/**
 * An antojo as a poster grid (FIL-I61-2), the default way to browse: scan many titles at once,
 * open any one into its ficha, save it with the bookmark. Pages of 30 with «Ver más».
 */
export const AntojoGridView = ({ titles, label, total }: { titles: ParaTiTitle[]; label: string; total: number }) => {
  const { shown, busy, save } = useParaTiActions(titles);
  const [pages, setPages] = useState(1);
  const visible = shown.slice(0, pages * GRID_PAGE);
  const remaining = shown.length - visible.length;

  if (shown.length === 0) {
    return (
      <div className="para-ti-empty" role="status">
        <p className="font-serif text-2xl text-paper">Ya no queda nada aquí</p>
        <p className="mt-2 text-sm text-fog">Prueba otro antojo o quita filtros.</p>
      </div>
    );
  }

  return (
    <section aria-label={`${label}: ${shown.length} títulos`} className="para-ti-grid-wrap">
      <div role="list" className="para-ti-grid">
        {visible.map((title, index) => (
          <ParaTiPoster
            key={title.catalogId}
            title={title}
            priority={index < 6}
            overlay={
              <button
                type="button"
                onClick={() => save(title)}
                disabled={busy != null}
                aria-label={`Guardar ${title.name} en Quiero ver`}
                title="Guardar en Quiero ver"
                className={cn("para-ti-grid-save", focusRing)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden="true" className="size-[18px]">
                  <path strokeLinejoin="round" d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.6L6 20V5.5a1 1 0 0 1 1-1Z" />
                </svg>
              </button>
            }
          />
        ))}
      </div>
      {remaining === 0 && total > titles.length ? (
        <p className="mt-6 text-center text-sm text-fog">
          Estos son los {titles.length} que más van contigo de {total}. Afina con Filtros para ver otros.
        </p>
      ) : null}
      {remaining > 0 ? (
        <div className="mt-6 flex justify-center">
          <button type="button" onClick={() => setPages((count) => count + 1)} className={cn("para-ti-cta is-ghost", focusRing)}>
            Ver {Math.min(GRID_PAGE, remaining)} más
          </button>
        </div>
      ) : null}
    </section>
  );
};
