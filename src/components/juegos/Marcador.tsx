import type { ReactNode } from "react";
import { Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { critterDe } from "@/components/juegos/monstruitos/quien";
import { Encabezado, Juego } from "@/components/juegos/piezas/Encabezado";
import { Tira } from "@/components/juegos/piezas/Piezas";
import { ConfetiUnaVez } from "@/components/juegos/ConfetiUnaVez";
import { cn } from "@/lib/cn";

export type Lado = {
  name: string;
  /** «—» while that side has not played; null draws no number at all (a cancelled duel). */
  score: string | null;
  /** «de 7», small under the number. */
  de?: string;
  marks: readonly boolean[];
};

/** How a duel ended (FIL-I96): the two monsters face to face, each with its score; the winner celebrates. */
export const Marcador = ({
  juego,
  detalle,
  titular,
  volver,
  volverLabel,
  yo,
  rival,
  gana,
  festejo,
  children,
  acciones,
  ...data
}: {
  juego: string;
  detalle?: string;
  titular: string;
  volver: string;
  volverLabel?: string;
  yo: Lado;
  rival: Lado;
  gana: "yo" | "rival" | null;
  /** The duel's name for the confetti, which falls once and not again each time the result is opened. */
  festejo: string;
  /** The detail under the scores; the strips of both sides when there is none, nothing with `false`. */
  children?: ReactNode;
  acciones?: ReactNode;
  [data: `data-${string}`]: string;
}) => {
  const critter = critterDe(rival.name);
  const sides = [
    { lado: "yo" as const, side: yo, critter: 0, seat: 0 },
    { lado: "rival" as const, side: rival, critter, seat: 1 },
  ];
  const total = Math.max(yo.marks.length, rival.marks.length);
  return (
    <Juego className="jg-final-duelo" {...data}>
      <Elenco critters={[0, critter]} />
      {gana === "yo" ? <ConfetiUnaVez clave={festejo} count={26} /> : null}
      <Encabezado titulo={juego} detalle={detalle} volver={volver} volverLabel={volverLabel} />
      <main className="jg-final-duelo-cuerpo">
        <section>
          <h2 className="jg-sf">{titular}</h2>
          <ol className="jg-final-duelo-lados" aria-label="Marcador">
            {sides.map(({ lado, side, critter: face, seat }) => (
              <li key={lado} data-lado={lado} data-gana={gana === lado ? "true" : undefined} data-pierde={gana && gana !== lado ? "true" : undefined}>
                <Monstruito critter={face} seat={seat} gesto={gana === lado ? "ok" : gana ? "no" : "n"} className={cn(gana === lado && "jg-estampa")} />
                {side.score == null ? null : (
                  <b className="jg-sf jg-num" data-retos={lado === "yo" ? "mi-marcador" : "su-marcador"}>
                    {side.score}
                    {side.de ? <small> {side.de}</small> : null}
                  </b>
                )}
                <span>{side.name}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="jg-final-duelo-pie">
          {children ??
            (total > 0 ? (
              <ul className="jg-final-duelo-tiras" data-retos="detalle">
                {sides.map(({ lado, side }) => (
                  <li key={lado}>
                    <span>{side.name}</span>
                    {side.marks.length > 0 ? (
                      <Tira results={side.marks} total={total} label={`${side.marks.filter(Boolean).length} aciertos de ${side.marks.length}`} />
                    ) : (
                      <em>Todavía no juega</em>
                    )}
                  </li>
                ))}
              </ul>
            ) : null)}
          {acciones}
        </section>
      </main>
    </Juego>
  );
};
