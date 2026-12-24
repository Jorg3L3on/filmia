import "@/components/juegos/portada/extras.css";
import { BackDisc } from "@/components/PageHeader";
import { ShimmerBlock } from "@/components/PageSkeletons";

const Lista = () => (
  <div>
    <ShimmerBlock className="mb-4 h-7 w-36 rounded-lg" />
    <ShimmerBlock className="h-[272px] rounded-[24px]" />
  </div>
);

/** Extras while it loads: the shape of the portada, so nothing jumps when the games arrive (FIL-I76-4, FIL-104). */
export default function Loading() {
  return (
    <div className="ex" aria-busy="true" aria-label="Cargando Extras" data-extras="cargando">
      <div>
        <header className="ex-cabeza">
          <BackDisc href="/" label="Volver a Inicio" />
          <div>
            <h1 className="ex-sf">Extras</h1>
            <ShimmerBlock className="mt-1 h-3.5 w-36 rounded-full" />
          </div>
        </header>
        <ShimmerBlock className="ex-carga-arriba" />
      </div>
      <div>
        <ShimmerBlock className="mb-4 h-7 w-44 rounded-lg" />
        <div className="ex-diarias">
          {[0, 1, 2, 3].map((index) => (
            <ShimmerBlock key={index} className="ex-carga-diaria" />
          ))}
        </div>
      </div>
      <ShimmerBlock className="ex-carga-juntos" />
      <div className="ex-listas">
        <Lista />
        <Lista />
      </div>
    </div>
  );
}
