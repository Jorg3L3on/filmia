"use client";

import Link from "next/link";
import { useEffect, useId, useState, useTransition } from "react";
import { universoPerson } from "@/app/actions/universo";
import { ShimmerBlock } from "@/components/PageSkeletons";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { Button } from "@/components/Button";
import { answerOr } from "@/lib/action-answer";
import { ROLE_LABEL, type UniversoNode } from "@/lib/universo/core";
import type { UniversoPerson } from "@/lib/universo/store";
import { cn } from "@/lib/cn";
import { buttonClass, focusRing, glassRowClass } from "@/lib/ui";

/**
 * U3 · one person of your universe: n de N, bridges, their «esenciales» and the
 * film that opens most bridges. Loaded on open (TMDB, cached).
 */
export const PersonSheet = ({ node, onClose }: { node: UniversoNode | null; onClose: () => void }) => {
  const headingId = useId();
  const [person, setPerson] = useState<UniversoPerson | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [, startLoad] = useTransition();

  useEffect(() => {
    if (!node) {
      return;
    }
    // A sheet for someone else is ignored until this one answers (`loaded` checks the key).
    startLoad(async () => {
      setFailed(null);
      const answer = await answerOr(
        () => universoPerson(node.key),
        (message) => {
          setFailed({ key: node.key, message });
          return null;
        },
      );
      if (answer) {
        setPerson(answer);
      }
    });
  }, [node, attempt]);

  const error = failed && failed.key === node?.key ? failed.message : null;
  const loaded = person && node && person.key === node.key ? person : null;

  return (
    <Sheet open={Boolean(node)} onClose={onClose} labelledBy={headingId} overlayLabel="Cerrar" align="bottom" dragDismiss portal>
      {node ? (
        <div className="flex flex-col gap-4 px-5 pb-5 pt-3">
          <SheetHandle className="self-center" />
          <header>
            <h2 id={headingId} className="font-serif text-2xl leading-tight text-paper">
              {node.name}
            </h2>
            <p className="text-sm text-fog">
              {ROLE_LABEL[node.role]}
              {loaded?.firstFilm ? ` · entró con ${loaded.firstFilm}` : ""}
            </p>
          </header>
          <dl className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-white/15 bg-white/[0.05] px-3 py-2.5">
              <dt className="text-sm text-fog">Vistas</dt>
              <dd className="font-serif text-2xl text-paper">
                {node.count}
                {loaded?.total ? <span className="text-[14px] text-fog"> de {loaded.total}</span> : null}
              </dd>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/[0.05] px-3 py-2.5">
              <dt className="text-sm text-fog">Puentes</dt>
              <dd className="font-serif text-2xl text-paper">{node.bridge ? node.count - 1 : 0}</dd>
            </div>
          </dl>
          {error ? (
            <div role="alert" className="flex flex-col items-center gap-3 py-2 text-center">
              <p className="text-[14px] text-fog">{error}</p>
              <Button variant="secondary" onClick={() => setAttempt((count) => count + 1)}>
                Reintentar
              </Button>
            </div>
          ) : !loaded ? (
            <div className="space-y-2" aria-busy="true" aria-label="Cargando">
              <ShimmerBlock className="h-4 w-56 rounded-full" />
              <ShimmerBlock className="h-16 w-full rounded-2xl" />
            </div>
          ) : (
            <>
              {loaded.esenciales && loaded.total ? (
                <p className="text-[14px] leading-snug text-paper/85">
                  Sus esenciales son {loaded.esenciales.size}, no {loaded.total}: {loaded.esenciales.names.slice(0, 4).join(", ")}
                  {loaded.esenciales.names.length > 4 ? "…" : "."}
                  {loaded.filmographyHref ? " Las otras están en su filmografía." : ""}
                </p>
              ) : null}
              {loaded.mostBridges ? (
                <Link
                  href={`/titulos/tmdb/pelicula/${loaded.mostBridges.tmdbId}`}
                  className={cn(glassRowClass, "press-scale block px-4 py-3 hover:bg-white/[0.04]", focusRing)}
                >
                  <p className="text-sm font-medium text-fog">La que más puentes abre</p>
                  <p className="mt-1 font-serif text-xl text-paper">
                    {loaded.mostBridges.name} <span aria-hidden="true">›</span>
                  </p>
                  <p className="text-sm text-fog">
                    {[
                      loaded.mostBridges.people.map((name) => `+ ${name}`).join(", "),
                      loaded.mostBridges.platformLabel,
                      loaded.mostBridges.runtime ? `${loaded.mostBridges.runtime} min` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </Link>
              ) : null}
              <div className="flex flex-col gap-2">
                {loaded.filmographyHref ? (
                  <Link href={loaded.filmographyHref} className={buttonClass({ variant: "secondary", size: "lg", className: "w-full press-scale" })}>
                    Ver toda su filmografía
                  </Link>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}
    </Sheet>
  );
};
