"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { empezarCon } from "@/app/actions/filas";
import { Luz } from "@/components/para-ti/filas/Luz";
import { Palomita } from "@/components/para-ti/filas/piezas";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { EMPEZAR_MIN, type FilaTitulo } from "@/lib/filas/types";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";

/** The first day: three films they liked, and there are rows. */
export const Empezar = ({ titles }: { titles: FilaTitulo[] }) => {
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>([]);
  const [saving, start] = useTransition();
  const missing = chosen.length < EMPEZAR_MIN;
  const last = titles.find((title) => title.key === chosen.at(-1));

  const listo = () =>
    start(async () => {
      const result = await empezarCon(chosen).catch(() => null);
      if (result?.ok) router.refresh();
      else showActionError({ title: TOAST_COPY.couldNotSave, description: result?.error ?? TOAST_COPY.connectionLostDetail });
    });

  return (
    <div className="fl" data-para-ti="empezar">
      <Luz color={(last ?? titles[0])?.ambient ?? null} />
      <header className="fl-tope">
        <h1 className="fl-h1 is-chico">¿Cuáles te gustaron?</h1>
      </header>
      <ul className="fl-cuadricula fl-lado mt-4">
        {titles.map((title, index) => {
          const on = chosen.includes(title.key);
          return (
            <li key={title.key}>
              <button
                type="button"
                className={cn("fl-portada fl-elegir press-scale", focusRing)}
                aria-pressed={on}
                aria-label={title.name}
                disabled={saving}
                onClick={() => setChosen((before) => (on ? before.filter((key) => key !== title.key) : [...before, title.key]))}
              >
                <PosterImage name={title.name} posterPath={title.posterPath} ratio="fill" sizes="(min-width: 64rem) 168px, 33vw" priority={index < 9} className="fl-portada-img" />
                <span className="fl-elegida" aria-hidden="true">
                  <Palomita size={18} width={2.6} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="fl-listo fl-lado">
        <button type="button" className={cn("cine-cristal press-scale", focusRing)} disabled={missing || saving} onClick={listo} aria-live="polite" data-para-ti="ver-mis-filas">
          {saving ? "Armando tus filas…" : missing ? `${chosen.length} de ${EMPEZAR_MIN}` : "Ver mis filas"}
        </button>
      </div>
    </div>
  );
};
