import { Renglon, type FilaJuego } from "@/components/juegos/portada/Renglon";

/** One compact list: a title, an optional aside and its rows. Empty lists are not drawn. */
const Lista = ({ id, title, aside, filas }: { id: string; title: string; aside?: string; filas: FilaJuego[] }) =>
  filas.length === 0 ? null : (
    <section aria-labelledby={id} className="scroll-mt-4" data-juegos={id}>
      <div className="mb-1 flex items-baseline justify-between gap-2.5 px-2">
        <h2 id={id} className="text-[17px] font-semibold text-paper">
          {title}
        </h2>
        {aside ? <span className="text-xs text-fog tabular-nums">{aside}</span> : null}
      </div>
      <ul className="flex flex-col">
        {filas.map((fila) => (
          <Renglon key={fila.id} fila={fila} />
        ))}
      </ul>
    </section>
  );

/**
 * The three compact lists under the «Juega ahora» card (FIL-I76): Las diarias, Esta semana and Con
 * tu grupo. `ahoraId` names the game the card already offers, so step 3 can keep it out of the lists.
 */
export const PortadaListas = ({
  diarias,
  semana,
  grupo,
  countdown,
}: {
  diarias: FilaJuego[];
  semana: FilaJuego[];
  grupo: FilaJuego[];
  /** «4 h 12 min» until the dailies change. */
  countdown: string;
  ahoraId?: string | null;
}) => (
  <>
    <Lista id="juegos-diarias" title={diarias.length === 1 ? "La diaria" : "Las diarias"} aside={`cambia${diarias.length === 1 ? "" : "n"} en ${countdown}`} filas={diarias} />
    <Lista id="juegos-semana" title="Esta semana" filas={semana} />
    <Lista id="juegos-grupo" title="Con tu grupo" filas={grupo} />
  </>
);
