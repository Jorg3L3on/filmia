import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { critterDe } from "@/components/juegos/monstruitos/quien";
import { Encabezado, Juego, Lavado } from "@/components/juegos/piezas/Encabezado";
import { Tira } from "@/components/juegos/piezas/Piezas";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import type { DayTableRow } from "@/lib/juegos/partidas";
import { tmdbPosterUrl } from "@/lib/tmdb-images";

/**
 * The day's result, the same for every daily (FIL-I96, board «Resultado»): the score as big as the
 * screen, hits over the line and misses under it, and the table among the person and who they know.
 * Those who have not played are a count, never names.
 */
export const Resultado = ({
  nombre,
  detalle,
  volver = JUEGOS_PATH,
  volverLabel,
  score,
  total,
  marks,
  streak,
  fondo,
  acciones,
  tabla,
  notYet,
  rowScore,
  rowExtra,
  children,
  pie,
  ...data
}: {
  nombre: string;
  /** «n.º 42». */
  detalle: string;
  volver?: string;
  volverLabel?: string;
  score: number;
  total: number;
  /** One per answer, in order; empty draws no strip. */
  marks: readonly boolean[];
  /** Days in a row, this one included. */
  streak: number;
  /** The poster whose colors light the screen. */
  fondo: string | null;
  acciones: ReactNode;
  tabla: Array<DayTableRow & { me: boolean }>;
  notYet: number;
  /** What a finished row shows on the right. */
  rowScore?: (row: DayTableRow) => ReactNode;
  /** A small line under a finished row's name. */
  rowExtra?: (row: DayTableRow) => ReactNode;
  /** Anything of its own (La cuadrícula's grid). */
  children?: ReactNode;
  pie?: ReactNode;
  [data: `data-${string}`]: string;
}) => {
  const finished = tabla.filter((row) => row.finished);
  const halfway = tabla.filter((row) => !row.finished && !row.me);
  const alone = finished.length === 1 && finished[0]!.me;
  const hits = marks.filter(Boolean).length;
  const misses = marks.length - hits;
  const rows = [...finished, ...halfway];
  return (
    <Juego className="jg-resultado" {...data}>
      <Elenco critters={rows.map((row) => critterDe(row.userId))} />
      <Lavado src={tmdbPosterUrl(fondo, "w185")} />
      <Encabezado titulo={nombre} detalle={detalle} volver={volver} volverLabel={volverLabel} />
      <main className="jg-resultado-cuerpo">
        <section className="jg-resultado-mio" aria-label="Tu resultado">
          <div className="jg-resultado-cuenta" style={{ "--cifras": String(score).length } as CSSProperties} role="img" aria-label={`${score} de ${total}`}>
            <b className="jg-sf jg-num jg-neon jg-estampa">{score}</b>
            <span>
              {streak >= 2 ? <em>{streak} días seguidos</em> : null}
              <span className="jg-sf jg-num">de {total}</span>
            </span>
          </div>
          {marks.length > 0 ? <Tira className="jg-tira--grande" results={marks} label={`${hits} ${hits === 1 ? "acierto" : "aciertos"} arriba de la línea y ${misses} ${misses === 1 ? "fallo" : "fallos"} abajo`} /> : null}
          <div className="jg-resultado-acciones">{acciones}</div>
          {children}
        </section>
        <section className="jg-resultado-tabla" aria-labelledby="jg-tabla">
          <h2 id="jg-tabla" className="jg-sf">
            La tabla de hoy
          </h2>
          {alone ? <p>Eres la primera persona de tu gente en jugar hoy.</p> : null}
          <ol data-diaria="tabla">
            {rows.map((row, index) => (
              <li key={row.partidaId} data-yo={row.me ? "true" : undefined}>
                <b className="jg-sf jg-num">{row.finished ? row.place : "·"}</b>
                <Monstruito critter={critterDe(row.userId)} seat={index} gesto={row.finished && row.place === 1 ? "ok" : "n"} />
                <span>
                  <b>{row.me ? "Tú" : row.name}</b>
                  {row.finished ? rowExtra ? <em>{rowExtra(row)}</em> : null : <em>Va a medias</em>}
                </span>
                {row.finished ? <b className="jg-sf jg-num">{rowScore ? rowScore(row) : row.score}</b> : null}
              </li>
            ))}
          </ol>
          {notYet > 0 ? <p>{notYet === 1 ? "Falta una cuenta por jugar hoy." : `Faltan ${notYet} cuentas por jugar hoy.`}</p> : null}
          {pie}
          <Link href={JUEGOS_PATH} className="jg-resultado-volver">
            Volver a Extras
          </Link>
        </section>
      </main>
    </Juego>
  );
};

/** A list of films with what the game asked about each. */
export const ListaPeliculas = ({ films }: { films: ReadonlyArray<{ name: string; value: ReactNode; ok?: boolean; imagen: ReactNode }> }) => (
  <ol className="jg-linea-lista">
    {films.map((film, index) => (
      <li key={index}>
        <span className="jg-linea-mini">{film.imagen}</span>
        <span>
          <b>{film.name}</b>
        </span>
        <b className="jg-sf jg-num" data-ok={film.ok == null ? undefined : String(film.ok)}>
          {film.value}
        </b>
      </li>
    ))}
  </ol>
);
