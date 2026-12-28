import { Button } from "@/components/Button";
import { cn } from "@/lib/cn";
import { glassRowClass } from "@/lib/ui";
import type { UniversoView } from "@/lib/universo/store";

const ISLAND_WORD = (n: number) => (n === 1 ? "Una isla" : n === 2 ? "Dos islas" : n === 3 ? "Tres islas" : `${n} islas`);

/**
 * U2 · islands before bridges: with no bridge yet, the hook is closing the smallest island (the
 * director closest to complete) and the next film it needs. With bridges, the same panel reads
 * «Más cerca de cerrarse».
 */
export const ClosestPanel = ({ view }: { view: UniversoView }) => {
  const { universo, closest } = view;
  if (!closest) {
    return null;
  }
  const noBridges = universo.bridges.length === 0 && universo.islands.length > 1;
  return (
    <section aria-labelledby="universo-closest" className={cn(glassRowClass, "px-4 py-4")}>
      <h3 id="universo-closest" className="text-sm font-medium text-fog">
        {noBridges ? `${ISLAND_WORD(universo.islands.length)}, ningún puente` : "Más cerca de cerrarse"}
      </h3>
      <p className="mt-1.5 text-[14px] leading-snug text-paper/90">
        {noBridges ? "Nadie se repite entre tus películas. El gancho no es unirlas: es cerrar la más chica. " : ""}
        <strong className="font-semibold text-paper">{closest.node.name}</strong> tiene {closest.node.total} y ya llevas{" "}
        {closest.node.count}.
      </p>
      {closest.next ? (
        <p className="mt-2 text-sm text-fog">
          Sigue <span className="text-paper">{closest.next.name}</span>
          {closest.next.platformLabel ? ` · ${closest.next.platformLabel}` : ""} · {closest.node.name}{" "}
          {closest.node.personIds.length > 1 ? "pasan" : "pasa"} a{" "}
          {closest.node.count + 1} de {closest.node.total}
        </p>
      ) : null}
      {closest.next ? (
        <div className="mt-3 flex flex-col gap-2">
          {/* The next film's ficha: «Vi esto» or Quiero ver from there (FIL-I50-8, «¿Las viste?» is gone). */}
          <Button href={`/titulos/tmdb/pelicula/${closest.next.tmdbId}`} variant="secondary" size="md" className="h-auto! py-2 leading-snug">
            Ver {closest.next.name}
          </Button>
        </div>
      ) : null}
    </section>
  );
};
