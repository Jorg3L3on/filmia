import { CineFilmLink, CineHeading, CineIcon, FaceLine, PosterWash } from "@/components/cine/CineUi";
import { cineLinkClass, CineRail, railItemClass } from "@/components/cine/CineParts";
import { CinePoster } from "@/components/cine/CinePoster";
import { streamingCaption } from "@/components/cine/CineSections";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import type { Platform } from "@/db";
import type { HomeArrival } from "@/lib/cine";
import type { CineCard } from "@/lib/cine-page";
import { shortDirectorName } from "@/lib/cine-directors";
import { cn } from "@/lib/cn";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { platformOpenHref } from "@/lib/provider-links";
import { focusRing } from "@/lib/ui";

/** Yours when you have it, else the first one that streams it. */
const platformFor = (film: CineCard, mine: readonly Platform[]) => film.streaming.find((platform) => mine.includes(platform)) ?? film.streaming[0];

const VerAhora = ({ film, platform, className }: { film: CineCard; platform: Platform; className?: string }) => {
  const href = platformOpenHref(platform, film.name, null, "MOVIE");
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ver ahora ${film.name} en ${PLATFORM_SERVICE_LABEL[platform]}`}
      className={cn("cine-vidrio is-chico press-scale !pl-2.5 !pr-3.5", className, focusRing)}
    >
      <PlatformLogo platform={platform} size={24} className="rounded-md" /> Ver ahora
    </a>
  ) : null;
};

const Tarjeta = ({ film, mine, lead }: { film: CineCard; mine: readonly Platform[]; lead: boolean }) => {
  const platform = platformFor(film, mine);
  const director = film.directors[0];
  return (
    <div className={cn("cine-casa", lead && "is-grande")}>
      <PosterWash film={film} className="is-tarjeta" />
      <span className="cine-poster cine-casa-arte">
        <PosterImage name="" posterPath={film.posterPath} ratio="fill" sizes="146px" />
      </span>
      <div className="min-w-0">
        {/* The whole card opens the ficha; «Ver ahora» sits above that layer. */}
        <CineFilmLink film={film} className="cine-casa-enlace">
          <span className={cn("cine-casa-titulo", !lead && film.name.length > 11 && "is-larga")}>{film.name}</span>
        </CineFilmLink>
        {film.known ? (
          <FaceLine face={film.known} className={cn("mt-2.5", lead ? "flex" : "hidden lg:flex")} />
        ) : null}
        {director && !film.known ? (
          <p className={cn("mt-2.5 text-sm leading-[18px] text-[#c4cad1]", !lead && "hidden lg:block")}>De {director.name}</p>
        ) : null}
        {platform ? (
          <>
            {lead ? null : <p className="mt-[5px] truncate text-[13px] font-semibold leading-[17px] text-[#ffb08c] min-[390px]:text-sm min-[390px]:leading-[17px] lg:hidden">En {PLATFORM_SERVICE_LABEL[platform]}</p>}
            <VerAhora film={film} platform={platform} className={cn("z-[2] mt-4", !lead && "!hidden lg:!inline-flex")} />
          </>
        ) : null}
        {director && !lead ? <p className="mt-0.5 truncate text-[13px] leading-4 text-[#c4cad1] lg:hidden">{shortDirectorName(director.name)}</p> : null}
      </div>
    </div>
  );
};

export type HomeCard = CineCard & Pick<HomeArrival, "onMine">;

/** Out of theaters, streaming in Mexico and not seen by you: yours in front, the rest one tap away. */
export const YaEnCasa = ({ films, mine }: { films: HomeCard[]; mine: readonly Platform[] }) => {
  if (films.length === 0) {
    return null;
  }
  const front = (mine.length > 0 ? films.filter((film) => film.onMine) : films).slice(0, 3);
  const rest = films.filter((film) => !front.includes(film));
  const elsewhere = mine.length > 0 && rest.every((film) => !film.onMine);
  return (
    <section aria-labelledby="casa-h" data-cine="casa">
      <CineHeading id="casa-h" title="Ya en casa" aside="Salieron del cine y no las has visto" />
      {front.length > 0 ? (
        <ul className={cn("cine-casas", front.length === 1 && "is-una", front.length === 2 && "is-dos")}>
          {front.map((film, index) => (
            <li key={film.catalogId} className="min-w-0">
              <Tarjeta film={film} mine={mine} lead={index === 0} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-[#c4cad1]">Ninguna ha llegado a tus plataformas todavía.</p>
      )}
      {rest.length > 0 ? (
        <details className="cine-mas mt-1">
          <summary className={cn(cineLinkClass, "cursor-pointer")}>
            {rest.length} más{elsewhere ? " en otras plataformas" : ""} <CineIcon name="right" className="size-4" />
          </summary>
          <div className="pt-2">
            <CineRail label="Más películas ya en casa">
              {rest.map((film) => (
                <div key={film.catalogId} role="listitem" className={railItemClass}>
                  <CinePoster
                    film={film}
                    badge={film.streaming[0] ? <PlatformLogo platform={platformFor(film, mine)!} size={22} className="rounded-md shadow-md" /> : null}
                    caption={streamingCaption(film.streaming)}
                  />
                </div>
              ))}
            </CineRail>
          </div>
        </details>
      ) : null}
    </section>
  );
};
