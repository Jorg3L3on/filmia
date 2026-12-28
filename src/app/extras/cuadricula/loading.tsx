import "@/components/juegos/portada/extras.css";
import { Encabezado } from "@/components/juegos/piezas/Encabezado";
import { ShimmerBlock } from "@/components/PageSkeletons";

/** While the grid loads (the first open of the day reads three filmographies): its shape, no names (FIL-I57-4). */
export default function CuadriculaLoading() {
  return (
    <div className="tanda-screen mx-auto flex w-full max-w-md flex-1 flex-col">
      <div className="ex ex-pagina jg flex-1" data-tinte="cuadricula" aria-busy="true" aria-label="Cargando La cuadrícula">
        <div className="ex-ambiente" aria-hidden="true" />
        <Encabezado titulo="La cuadrícula" />
        <div className="ex-cuadri">
          {Array.from({ length: 16 }, (_, index) =>
            index < 4 ? (
              <span key={index} className="min-h-10" />
            ) : index % 4 === 0 ? (
              <span key={index} className="ex-cuadri-fila">
                <ShimmerBlock className="size-10 rounded-full" />
                <ShimmerBlock className="h-3 w-12 rounded-full" />
              </span>
            ) : (
              <ShimmerBlock key={index} className="aspect-[2/3] rounded-[14px]" />
            ),
          )}
        </div>
        <ShimmerBlock className="h-14 rounded-[24px]" />
        <ShimmerBlock className="h-24 rounded-[24px]" />
      </div>
    </div>
  );
}
