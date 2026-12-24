import { Encabezado, Juego } from "@/components/juegos/piezas/Encabezado";

/** While a game loads: its header and the shape of its screen, no films (FIL-I96). */
export const Carga = ({ titulo, forma = "foto", volver }: { titulo: string; forma?: "duelo" | "foto" | "caras" | "linea"; volver?: string }) => (
  <Juego className="jg-carga" aria-busy="true" aria-label={`Cargando ${titulo}`} data-forma-carga={forma}>
    <Encabezado titulo={titulo} volver={volver} />
    <div className="jg-carga-cuerpo" aria-hidden="true">
      {Array.from({ length: forma === "duelo" ? 2 : forma === "caras" ? 6 : 1 }, (_, index) => (
        <i key={index} />
      ))}
    </div>
  </Juego>
);
