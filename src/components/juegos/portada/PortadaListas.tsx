import { Renglon, type FilaJuego } from "@/components/juegos/portada/Renglon";

/**
 * One compact list: a title, an optional aside and its rows. An empty list draws only its anchor,
 * so a link to `/extras#<id>` (the old portada's sections) still lands on the lists.
 */
const Lista = ({
  id,
  title,
  aside,
  filas,
}: {
  id: string;
  title: string;
  aside?: string;
  filas: FilaJuego[];
}) =>
  filas.length === 0 ? (
    <span id={id} className="block scroll-mt-4" aria-hidden="true" />
  ) : (
    <section aria-labelledby={id} className="scroll-mt-4" data-juegos={id}>
      <div className="mb-1 flex items-baseline justify-between gap-2.5 px-2">
        <h2 id={id} className="text-[17px] font-semibold text-paper">
          {title}
        </h2>
        {aside ? (
          <span className="text-xs text-fog tabular-nums">{aside}</span>
        ) : null}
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
 * tu grupo. `ahoraId` names the game the card already offers: it is left out of every list, so no
 * game shows twice on the portada.
 */
export const PortadaListas = ({
  diarias,
  semana,
  grupo,
  countdown,
  ahoraId,
}: {
  diarias: FilaJuego[];
  semana: FilaJuego[];
  grupo: FilaJuego[];
  /** «4 h 12 min» until the dailies change. */
  countdown: string;
  ahoraId?: string | null;
}) => {
  const sinAhora = (filas: FilaJuego[]) =>
    ahoraId ? filas.filter((fila) => fila.id !== ahoraId) : filas;
  const restantes = sinAhora(diarias);
  return (
    <>
      <Lista
        id="juegos-diarias"
        title={restantes.length === 1 ? "La diaria" : "Las diarias"}
        aside={`cambia${restantes.length === 1 ? "" : "n"} en ${countdown}`}
        filas={restantes}
      />
      <Lista id="juegos-semana" title="Esta semana" filas={sinAhora(semana)} />
      <Lista id="juegos-grupo" title="Con tu grupo" filas={sinAhora(grupo)} />
    </>
  );
};
