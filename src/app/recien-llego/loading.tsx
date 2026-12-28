import { BackDisc } from "@/components/PageHeader";
import { ShimmerBlock } from "@/components/PageSkeletons";
import { RECIEN_LLEGO_WINDOW_DAYS } from "@/lib/recien-llego";

/** «Recién llegó» while the page loads: the real heading, so it does not move when it lands. */
export default function Loading() {
  return (
    <div className="rlp-pagina mx-auto w-full max-w-5xl py-6" aria-busy="true" aria-label="Cargando Recién llegó">
      <header className="rlp-head">
        <BackDisc href="/" label="Volver a Inicio" />
        <div className="min-w-0">
          <h1 className="font-serif">
            Recién <em>llegó</em>
          </h1>
          <p>Últimos {RECIEN_LLEGO_WINDOW_DAYS} días en tus plataformas</p>
        </div>
      </header>
      <div className="flex flex-col gap-3.5" aria-hidden="true">
        <ShimmerBlock className="h-11 w-full rounded-full" />
        <ShimmerBlock className="h-12 w-60 rounded-full" />
        <ShimmerBlock className="h-56 w-full rounded-[1.1rem]" />
      </div>
    </div>
  );
}
