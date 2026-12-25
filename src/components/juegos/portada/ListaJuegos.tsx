import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { Trazo } from "@/components/juegos/portada/Trazos";

export type Fila = {
  id: string;
  name: string;
  /** Null: not open yet; the row holds its place with its date. */
  href: string | null;
  sub: string;
  /** «Récord 11», «Faltan 3»; «4 ene» or «Pronto» for a game to come. */
  estado?: string;
  /** The state asks for the person. */
  fresco?: boolean;
};

const caja = (style: CSSProperties) => <i style={style} />;

/** A small drawing of what each game is. */
const DIBUJOS: Record<string, ReactNode> = {
  tanda: ["#d6dade", "#f3f4f5", "#7f8b96"].map((background, index) => (
    <i key={background} style={{ left: 9 + index * 8, top: 13 + Math.abs(index - 1) * 2, width: 20, height: 29, borderRadius: 4, rotate: `${(index - 1) * 11}deg`, background, boxShadow: "0 2px 6px rgb(0 0 0 / .5)" }} />
  )),
  libre: <Trazo name="mas" size={26} />,
  duelos: (
    <>
      {caja({ left: 7, top: 17, width: 20, height: 20, borderRadius: "50%", background: "#f3f4f5" })}
      {caja({ right: 7, top: 17, width: 20, height: 20, borderRadius: "50%", border: "2px dashed #fff" })}
    </>
  ),
  grupo: (
    <>
      <Elenco critters={[5, 28]} />
      {caja({ left: 0, right: 0, top: 15, borderTop: "2px dashed rgb(255 255 255 / .7)" })}
      <i style={{ left: 5, bottom: -5, display: "flex" }}>
        <Monstruito critter={5} seat={8} size={22} busto style={{ color: "#ee8d68" }} />
        <Monstruito critter={28} seat={8} size={22} busto style={{ color: "#a9c0ee" }} />
      </i>
    </>
  ),
  // Two names for one film: the one from here and, in gold, the one Spain gave it.
  "asi-le-pusieron": (
    <>
      {caja({ left: 7, top: 12, width: 30, height: 13, borderRadius: 4, background: "rgb(255 255 255 / .85)" })}
      {caja({ right: 7, bottom: 12, width: 30, height: 13, borderRadius: 4, background: "var(--ex-oro)" })}
      <i className="ex-sf" style={{ right: 16, bottom: 10, fontSize: 15, lineHeight: "17px", fontStyle: "normal", color: "#241a02" }}>
        ñ
      </i>
    </>
  ),
  // A film's card and the question everybody answers about it.
  "a-poco-existe": (
    <>
      {caja({ left: 8, top: 9, width: 26, height: 36, borderRadius: 4, rotate: "-6deg", background: "linear-gradient(160deg, #f0cdd6, #b0607a)" })}
      <i className="ex-sf" style={{ right: 8, top: 12, fontSize: 30, lineHeight: "30px", fontStyle: "normal", color: "#fff" }}>
        ?
      </i>
    </>
  ),
  estrenos: (
    <>
      {caja({ left: 9, top: 7, width: 27, height: 40, borderRadius: 4, rotate: "-5deg", background: "linear-gradient(160deg, #e6c9dd, #a06a90)" })}
      <i className="ex-boleto ex-sf" style={{ "--m": "3px", right: 5, bottom: 7, width: 25, height: 20, fontSize: 14, fontStyle: "normal", background: "var(--ex-oro)", color: "#241a02" } as CSSProperties}>
        ?
      </i>
    </>
  ),
  bingo: (
    <span style={{ display: "grid", gridTemplateColumns: "repeat(3, 10px)", gap: 3 }}>
      {Array.from({ length: 9 }, (_, index) => (
        <b key={index} style={{ height: 10, borderRadius: 3, background: `rgb(255 255 255 / ${index === 2 || index === 3 ? 0.9 : 0.28})` }} />
      ))}
    </span>
  ),
  liga: <Trazo name="barras" size={29} />,
  muro: (
    <span style={{ display: "grid", gridTemplateColumns: "repeat(2, 15px)", gap: 4 }}>
      {Array.from({ length: 4 }, (_, index) => (
        <b key={index} style={{ height: 15, borderRadius: 4, background: "rgb(255 255 255 / .4)" }} />
      ))}
    </span>
  ),
};

const Contenido = ({ fila }: { fila: Fila }) => (
  <>
    <span className="ex-mini" data-tinte={fila.id} aria-hidden="true">
      {DIBUJOS[fila.id] ?? DIBUJOS.muro}
    </span>
    <span className="ex-fila-texto">
      <span className="ex-sf">{fila.name}</span>
      <span className="ex-num">{fila.sub}</span>
    </span>
    {fila.estado ? (
      <span className="ex-fila-estado ex-num" data-fresco={fila.fresco ? "" : undefined} data-extras="estado">
        {fila.estado}
      </span>
    ) : null}
  </>
);

/** A compact list of games (FIL-104): «A tu ritmo» and «Con tu gente». The whole row is the link. */
export const ListaJuegos = ({ id, titulo, filas }: { id: string; titulo: string; filas: Fila[] }) =>
  filas.length === 0 ? null : (
    <section aria-labelledby={id} data-extras="lista">
      <div className="ex-titulo">
        <h2 id={id} className="ex-sf">
          {titulo}
        </h2>
      </div>
      <ul className="ex-tarjeta ex-lista">
        {filas.map((fila) => (
          <li key={fila.id}>
            {fila.href ? (
              <Link href={fila.href} className="ex-fila ex-toca" data-juego={fila.id}>
                <Contenido fila={fila} />
                <Trazo name="sig" size={17} />
              </Link>
            ) : (
              <div className="ex-fila is-pronto" data-juego={fila.id} data-pronto="">
                <Contenido fila={fila} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
