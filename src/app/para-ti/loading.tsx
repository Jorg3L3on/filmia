import { BarraAntojo } from "@/components/para-ti/filas/BarraAntojo";
import { FilasEsqueleto } from "@/components/para-ti/filas/Esqueleto";

/** Para ti while its rows load: the title and «Se me antoja…» already work, the rest are empty covers. */
export default function Loading() {
  return (
    <div className="fl" aria-busy="true" aria-label="Cargando Para ti">
      <header className="fl-tope">
        <h1 className="fl-h1">Para ti</h1>
      </header>
      <BarraAntojo />
      <div className="fl-filtros" aria-hidden="true" data-skeleton="filtros">
        <span className="fl-hueco h-11 w-32 !rounded-full" />
        <span className="fl-hueco h-11 w-24 !rounded-full" />
        <span className="fl-hueco h-11 w-20 !rounded-full" />
      </div>
      <div className="fl-filas">
        <FilasEsqueleto grande />
      </div>
    </div>
  );
}
