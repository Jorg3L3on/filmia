import Link from "next/link";
import type { CSSProperties } from "react";
import { Trazo } from "@/components/juegos/portada/Trazos";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { DiariaPortada } from "@/lib/juegos/portada-diarias";
import { tmdbProfileUrl } from "@/lib/tmdb-images";

const Poster = ({ posterPath, className }: { posterPath: string; className: string }) => (
  <span className={className}>
    <PosterImage name="" posterPath={posterPath} ratio="fill" sizes="(min-width: 760px) 280px, 50vw" />
  </span>
);

/** Each daily drawn with what one does in it. A round nobody could read leaves the drawing without its film. */
const Arte = ({ diaria, day }: { diaria: DiariaPortada; day: string }) => {
  const { id, vista, posters, state } = diaria;
  if (id === "mayor")
    return (
      <>
        {posters.map((posterPath) => (
          <Poster key={posterPath} posterPath={posterPath} className={posters.length === 1 ? "is-llena" : "is-media"} />
        ))}
        <i className="ex-raya" />
      </>
    );
  if (id === "detalle") {
    if (state === "played") return posters[0] ? <Poster posterPath={posters[0]} className="is-llena" /> : null;
    if (vista?.id !== "detalle") return null;
    const poster = vista.view.posters[vista.view.current ?? 0]!;
    const src = vista.view.partidaId ? `/extras/detalle/recorte/${vista.view.partidaId}?p=${poster.index}&n=${poster.level}` : `/extras/detalle/recorte/hoy?dia=${day}`;
    // eslint-disable-next-line @next/next/no-img-element -- a server-cut crop, private and never optimized.
    return <img src={src} alt="" loading="lazy" />;
  }
  if (id === "linea")
    return (
      <>
        <span className="ex-diaria-linea">
          {posters[0] ? <Poster posterPath={posters[0]} className="ex-poster" /> : null}
          <span className="ex-hueco">
            <Trazo name="plus" size={18} />
          </span>
          {posters[1] ? <Poster posterPath={posters[1]} className="ex-poster" /> : null}
        </span>
        <i className="ex-raya" />
      </>
    );
  if (id === "reparto") {
    if (state === "played" && posters[0]) return <Poster posterPath={posters[0]} className="is-llena" />;
    const person = vista?.id === "reparto" ? vista.view.cast.at(-1) : undefined;
    return (
      <span className="ex-diaria-caras">
        {person ? (
          <span className="ex-cara">
            <PosterImage name="" posterPath={tmdbProfileUrl(person.profilePath)} ratio="fill" sizes="88px" tmdbSize="w185" />
          </span>
        ) : null}
        {(person ? [1, 2] : [1, 2, 3]).map((index) => (
          <span key={index} className="ex-tapada ex-sf">
            ?
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="ex-casillas">
      {Array.from({ length: 9 }, (_, index) => (
        <i key={index} />
      ))}
    </span>
  );
};

const Estado = ({ diaria }: { diaria: DiariaPortada }) =>
  diaria.state === "played" ? (
    <span className="ex-boleto ex-sello ex-num" data-extras="estado">
      {diaria.score} de {diaria.total}
    </span>
  ) : diaria.state === "half" ? (
    <span className="ex-estado ex-num" style={{ "--va": `${Math.round((100 * diaria.done) / Math.max(1, diaria.steps))}%` } as CSSProperties} data-extras="estado">
      A medias, {diaria.done} de {diaria.steps}
    </span>
  ) : diaria.state === "none" ? (
    <span className="ex-estado" data-extras="estado">
      Hoy descansa
    </span>
  ) : (
    <span className="ex-estado" data-extras="estado">
      Nueva
    </span>
  );

/** The dailies that are not on the big card, each with how it went today (FIL-104). */
export const Diarias = ({ diarias, titulo, countdown, day }: { diarias: DiariaPortada[]; titulo: string; countdown: string; day: string }) => (
  <section aria-labelledby="juegos-diarias" data-extras="diarias">
    <div className="ex-titulo">
      <h2 id="juegos-diarias" className="ex-sf">
        {titulo}
      </h2>
      <p className="ex-num">
        {diarias.length === 1 ? "Cambia" : "Cambian"} en {countdown}
      </p>
    </div>
    <ul className="ex-diarias" data-n={diarias.length} style={{ "--n": Math.max(2, diarias.length) } as CSSProperties}>
      {diarias.map((diaria) => (
        <li key={diaria.id}>
          <Link href={diaria.href} className={cn("ex-tarjeta ex-diaria ex-toca", (diaria.state === "played" || diaria.state === "none") && "is-jugada")} data-tinte={diaria.id} data-juego={diaria.id}>
            <div className="ex-diaria-arte" aria-hidden="true">
              <Arte diaria={diaria} day={day} />
            </div>
            <div className="ex-diaria-pie">
              <h3 className="ex-sf">{diaria.name}</h3>
              <Estado diaria={diaria} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  </section>
);
