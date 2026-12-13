import Link from "next/link";
import { GameGlyph } from "@/components/juegos/JuegosPortada";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** One game in a compact list: thumbnail, name and state, the same for every game (FIL-IDEA37). */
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

export const Fila = ({ fila }: { fila: FilaJuego }) => (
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

/** «Las diarias», «Esta semana», «Con tu grupo»: a title, an optional aside and its rows. */
export const ListaCompacta = ({ id, title, aside, filas }: { id: string; title: string; aside?: string; filas: FilaJuego[] }) =>
  filas.length === 0 ? null : (
    <section aria-labelledby={id} className="scroll-mt-4" data-juegos={id}>
      <div className="mb-1 flex items-baseline justify-between gap-2.5 px-2">
        <h2 id={id} className="text-[17px] font-semibold text-paper">
          {title}
        </h2>
        {aside ? <span className="text-xs text-fog tabular-nums">{aside}</span> : null}
      </div>
      <ul className="flex flex-col">
        {filas.map((fila) => (
          <Fila key={fila.id} fila={fila} />
        ))}
      </ul>
    </section>
  );
