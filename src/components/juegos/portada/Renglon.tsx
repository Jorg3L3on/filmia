import Link from "next/link";
import { GameGlyph } from "@/components/juegos/JuegosPortada";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** One game in a compact list: thumbnail, name and state, the same for every game (FIL-I76). */
export type FilaJuego = {
  id: string;
  name: string;
  href: string;
  /** «Nueva», «Hoy: 7 de 10», «1 te toca»… */
  estado?: string;
  /** The state asks for the person (a new daily, a reto waiting). */
  fresh?: boolean;
  /** Real posters for the thumbnail, when the game has a film behind it. */
  posters?: string[];
};

export const Renglon = ({ fila }: { fila: FilaJuego }) => (
  <li>
    <Link href={fila.href} className={cn("flex min-h-14 items-center gap-3 rounded-2xl px-2 py-1.5 hover:bg-surface", focusRing)} data-juego={fila.id}>
      <GameGlyph id={fila.id} posters={fila.posters} />
      <span className="min-w-0 flex-1 truncate font-serif text-[17px] font-semibold text-paper">{fila.name}</span>
      {fila.estado ? (
        <span className={cn("shrink-0 text-xs font-semibold tabular-nums", fila.fresh ? "text-accent" : "text-fog")}>{fila.estado}</span>
      ) : null}
    </Link>
  </li>
);
