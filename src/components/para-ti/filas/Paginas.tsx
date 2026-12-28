"use client";

import { useState, type ReactNode } from "react";
import { BackDisc } from "@/components/BackDisc";
import { CaraRedonda, Riel } from "@/components/para-ti/filas/Fila";
import { Luz } from "@/components/para-ti/filas/Luz";
import { Anillo, Portada, Puntos } from "@/components/para-ti/filas/piezas";
import { useMenu, useTitulos } from "@/components/para-ti/filas/useAcciones";
import { PlatformLogo } from "@/components/PlatformLogo";
import type { Platform } from "@/db/enums";
import { averageStars } from "@/lib/cine-people";
import { cn } from "@/lib/cn";
import type { PersonaVista } from "@/lib/filas/persona";
import type { FilaVista } from "@/lib/filas/types";
import { formatStarScore, PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { tmdbBackdropUrl, tmdbPosterUrl, tmdbProfileUrl } from "@/lib/tmdb-images";
import { focusRing } from "@/lib/ui";

/** Where a row leads: all of it, the route to a premiere, or one person's work. */

const TRES = "(min-width: 64rem) 168px, 33vw";

const Barra = ({ children }: { children?: ReactNode }) => (
  <div className="fl-arriba">
    <BackDisc href="/para-ti" label="Volver a Para ti" />
    {children}
  </div>
);

const Opciones = ({ fila, abrir }: { fila: FilaVista; abrir: (fila: FilaVista) => void }) => (
  <button type="button" className={cn("cine-disco press-scale", focusRing)} aria-label={`Opciones de ${fila.title}`} aria-haspopup="dialog" onClick={() => abrir(fila)} data-para-ti="opciones">
    <Puntos />
  </button>
);

export const PaginaFila = ({ fila }: { fila: FilaVista }) => {
  const { sostener, alDia, capa } = useTitulos();
  const { abrir, hoja } = useMenu();
  const [solo, setSolo] = useState<Platform | null>(null);
  const titles = alDia(fila.titles);
  const platforms = [...new Set(titles.flatMap((title) => title.platform ?? []))];
  const chosen = solo && platforms.includes(solo) ? solo : null;
  const shown = chosen ? titles.filter((title) => title.platform === chosen) : titles;
  return (
    <div className="fl" data-para-ti="fila">
      <Luz color={titles.find((title) => title.ambient)?.ambient ?? null} />
      <Barra>
        <Opciones fila={fila} abrir={abrir} />
      </Barra>
      <header className="fl-lado mt-4">
        {fila.why ? <p className="fl-porque">{fila.why}</p> : null}
        <h1 className="fl-h1">{fila.title}</h1>
      </header>
      {platforms.length > 1 ? (
        <div className="fl-plataformas" role="group" aria-label="Dónde verlas">
          <button type="button" className={cn("cine-vidrio is-chico fl-chip", focusRing)} aria-pressed={chosen === null} onClick={() => setSolo(null)}>
            Todas
          </button>
          {platforms.map((platform) => (
            <button key={platform} type="button" className={cn("cine-disco press-scale", focusRing)} aria-label={`Solo en ${PLATFORM_SERVICE_LABEL[platform]}`} aria-pressed={chosen === platform} onClick={() => setSolo(platform)}>
              <PlatformLogo platform={platform} size={26} className="rounded-[7px]" />
            </button>
          ))}
        </div>
      ) : null}
      {fila.gente ? (
        <ul className="fl-gente fl-lado">
          {fila.gente.map((cara) => (
            <li key={cara.id}>
              <CaraRedonda cara={cara} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="fl-cuadricula fl-lado mt-4">
          {shown.map((title, index) => (
            <li key={title.key}>
              <Portada title={title} sizes={TRES} priority={index < 9} onHold={sostener} />
            </li>
          ))}
        </ul>
      )}
      {capa}
      {hoja}
    </div>
  );
};

export const PaginaRuta = ({ fila }: { fila: FilaVista }) => {
  const { sostenerEnRuta, alDia, capa } = useTitulos();
  const { abrir, hoja } = useMenu();
  const titles = alDia(fila.titles, true);
  const seen = titles.filter((title) => title.seen).length;
  const next = titles.find((title) => !title.seen)?.key;
  const estreno = fila.estreno;
  const poster = tmdbPosterUrl(estreno?.posterPath, "w780");
  const wide = tmdbBackdropUrl(estreno?.backdropPath, "w1280");
  return (
    <div className="fl" data-para-ti="ruta">
      <Portadon poster={poster} wide={wide} />
      <Barra>
        <Opciones fila={fila} abrir={abrir} />
      </Barra>
      <header className="fl-heroe fl-lado">
        <Anillo seen={seen} total={titles.length} grande />
        <h1 className="fl-h1 is-ruta">{fila.title}</h1>
      </header>
      <ol className="fl-cuadricula fl-lado mt-5">
        {titles.map((title, index) => (
          <li key={title.key}>
            <Portada title={title} sizes={TRES} priority={index < 6} onHold={sostenerEnRuta}>
              {title.key === next ? <span className="fl-toca">Te toca</span> : null}
            </Portada>
          </li>
        ))}
      </ol>
      {capa}
      {hoja}
    </div>
  );
};

/** The art behind a page's top: the poster on a phone, the wide picture on a desktop. */
const Portadon = ({ poster, wide, persona = false }: { poster: string | null; wide: string | null; persona?: boolean }) => (
  <div className={cn("fl-portadon", persona && "is-persona")} aria-hidden="true">
    {poster || wide ? (
      <picture>
        {wide ? <source media="(min-width: 64rem)" srcSet={wide} /> : null}
        <img src={poster ?? wide!} alt="" fetchPriority="high" />
      </picture>
    ) : null}
  </div>
);

export const PaginaPersona = ({ persona, fila }: { persona: PersonaVista; fila: FilaVista | null }) => {
  const { sostener, sostenerEnRuta, alDia, capa } = useTitulos();
  const { abrir, hoja } = useMenu();
  const faltan = alDia(persona.faltan);
  // One just marked as seen moves to «Ya viste».
  const recien = alDia(persona.faltan, true).filter((title) => title.seen);
  const vistas = [...recien, ...alDia(persona.vistas, true)];
  return (
    <div className="fl" data-para-ti="persona">
      <Portadon poster={tmdbProfileUrl(persona.profilePath, "h632")} wide={null} persona />
      <Barra>{fila ? <Opciones fila={fila} abrir={abrir} /> : null}</Barra>
      <header className="fl-heroe fl-lado is-persona">
        <Anillo seen={vistas.length} total={Math.max(persona.total, vistas.length)} grande />
        <div className="min-w-0">
          <h1 className="fl-h1 is-persona">{persona.name}</h1>
          {persona.stars != null ? (
            <p className="mt-1 text-[15px] text-[#d3d9de]">
              <span className="sr-only">Tu promedio: </span>
              {averageStars(persona.stars)}
            </p>
          ) : null}
        </div>
      </header>
      {faltan.length > 0 ? (
        <section className="fl-fila is-grande !pt-6" aria-labelledby="faltan-h">
          <h2 id="faltan-h" className="fl-titulo is-seccion fl-lado">
            Te faltan
          </h2>
          <Riel>
            {faltan.map((title, index) => (
              <li key={title.key}>
                <Portada title={title} sizes="(min-width: 64rem) 232px, 158px" priority={index < 3} onHold={sostener} />
              </li>
            ))}
          </Riel>
        </section>
      ) : null}
      {vistas.length > 0 ? (
        <section className="pt-8" aria-labelledby="vistas-h">
          <h2 id="vistas-h" className="fl-titulo is-seccion fl-lado">
            Ya viste
          </h2>
          <ul className="fl-cuadricula fl-lado mt-3.5">
            {vistas.map((title) => (
              <li key={title.key}>
                {/* Here they are all seen: no check, the person's own stars instead. */}
                <Portada title={{ ...title, seen: false }} sizes={TRES} logo={false} onHold={() => sostenerEnRuta(title)}>
                  {title.rating != null ? (
                    <span className="fl-nota">
                      <span className="sr-only">Tu nota: </span>★ {formatStarScore(title.rating).replace(/\.0$/, "")}
                    </span>
                  ) : null}
                </Portada>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {capa}
      {hoja}
    </div>
  );
};
