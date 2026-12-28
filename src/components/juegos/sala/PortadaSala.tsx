import type { ReactNode } from "react";
import { PaginaExtras } from "@/components/juegos/portada/PaginaExtras";
import { AbrirSala } from "@/components/juegos/sala/AbrirSala";
import { salas } from "@/lib/juegos/sala/salas";
import { requireUserId } from "@/lib/session";

/**
 * The door in Extras of a game played in a room (FIL-107, FIL-121, FIL-124): what it is, how it is
 * played and «Abrir sala». The game itself lives in `/extras/sala/[clave]` on the shared screen and
 * `/sala/[clave]` on each phone.
 */
export const PortadaSala = async ({
  juego,
  tinte,
  titulo,
  personas,
  lema,
  jugar,
  children,
}: {
  juego: string;
  tinte: string;
  titulo: string;
  /** «de 3 a 8 personas». */
  personas: string;
  lema: string;
  /** The third step: what everybody does once inside. */
  jugar: readonly [titulo: string, texto: string];
  children?: ReactNode;
}) => {
  const abierta = await salas.mia(await requireUserId());
  const pasos = [
    ["Abre la sala aquí", "En la tele, una compu o una tableta: es la pantalla que todos van a ver."],
    ["Cada quien entra con su teléfono", "Escanean el código o escriben la clave. Nadie necesita cuenta. Tú también entras con el tuyo si quieres jugar."],
    jugar,
  ] as const;
  return (
    <PaginaExtras tinte={tinte} titulo={titulo} rotulo={`Extras · ${personas}`}>
      <p className="ex-lema">{lema}</p>
      <ol className="ex-panel ex-pasos">
        {pasos.map(([paso, texto], index) => (
          <li key={paso}>
            <span className="ex-sf" aria-hidden="true">
              {index + 1}
            </span>
            <span>
              <b>{paso}</b>
              <span>{texto}</span>
            </span>
          </li>
        ))}
      </ol>
      <AbrirSala juego={juego} abierta={abierta} />
      <p className="ex-nota">Una partida dura unos 15 minutos. La sala se cierra sola a las cuatro horas.</p>
      {children}
    </PaginaExtras>
  );
};
