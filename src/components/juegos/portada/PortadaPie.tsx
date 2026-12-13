import Link from "next/link";
import type { Juego } from "@/lib/juegos/core";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** «23 nov» from a `YYYY-MM-DD`. */
const shortDate = (day: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(".", "");

/**
 * Temporada and Próximamente in one small line at the end of Extras (FIL-IDEA37, decisión 3): what
 * comes and when. It never wraps; on a narrow phone the line slides sideways to show the rest.
 */
export const PortadaPie = ({ seasonal, soon }: { seasonal: Juego | null; soon: Juego[] }) =>
  !seasonal?.href && soon.length === 0 ? null : (
    <section id="juegos-temporada" aria-label="Temporada y próximamente" className="flex min-w-0 scroll-mt-4 flex-nowrap items-center gap-x-3 overflow-x-auto whitespace-nowrap px-2 text-xs text-fog [scrollbar-width:none]" data-juegos="linea-final">
      {seasonal?.href ? (
        <Link href={seasonal.href} className={cn("inline-flex min-h-11 shrink-0 items-center font-semibold text-star", focusRing)} data-juego={seasonal.id}>
          De temporada: {seasonal.name}
        </Link>
      ) : null}
      {soon.length > 0 ? (
        <span id="juegos-pronto" className="shrink-0 scroll-mt-4" data-juegos="pronto">
          Próximamente:{" "}
          {soon.map((juego, index) => (
            <span key={juego.id} data-juego={juego.id}>
              {index > 0 ? " · " : ""}
              <span className="text-paper">{juego.name}</span>
              {juego.launchedOn ? ` (${shortDate(juego.launchedOn)})` : ""}
            </span>
          ))}
        </span>
      ) : null}
    </section>
  );
