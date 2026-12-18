import { BackDisc } from "@/components/PageHeader";
import { ShimmerBlock } from "@/components/PageSkeletons";
import { PortadaLayout } from "@/components/juegos/portada/PortadaLayout";

/** One compact list while it loads: a title and rows the size of a real Renglon. */
const ListaSkeleton = ({ rows }: { rows: number }) => (
  <div className="space-y-2 px-2">
    <ShimmerBlock className="h-5 w-32 rounded-lg" />
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className="flex min-h-14 items-center gap-3 py-1.5">
        <ShimmerBlock className="size-11 shrink-0 rounded-xl" />
        <ShimmerBlock className="h-4 flex-1 rounded-full" />
        <ShimmerBlock className="h-3 w-14 rounded-full" />
      </div>
    ))}
  </div>
);

/**
 * Extras while it loads (FIL-I76-4): the shape of the portada (header, the «Juega ahora» card, the
 * three lists and the closing line), in the same layout, so nothing jumps when the games arrive.
 */
export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3.5 pb-10 lg:max-w-5xl" aria-busy="true" aria-label="Cargando Extras" data-juegos="cargando">
      <div className="flex items-center gap-3">
        <BackDisc href="/" label="Volver a Inicio" />
        <div className="min-w-0 space-y-1.5">
          <ShimmerBlock className="h-3 w-40 rounded-full" />
          <h1 className="font-serif text-[1.9rem] font-semibold leading-none text-paper">Extras</h1>
        </div>
      </div>
      <PortadaLayout
        juegaAhora={<ShimmerBlock className="h-[12rem] rounded-[1.5rem] lg:h-[20rem]" />}
        listas={
          <>
            <ListaSkeleton rows={3} />
            <ListaSkeleton rows={2} />
            <ListaSkeleton rows={2} />
          </>
        }
        linea={<ShimmerBlock className="mx-2 h-3 w-64 max-w-full rounded-full" />}
      />
    </div>
  );
}
