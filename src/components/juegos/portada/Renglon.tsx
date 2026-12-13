import Link from "next/link";
import { GameGlyph } from "@/components/juegos/portada/GameGlyph";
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

/**
 * The whole row is the link (at least 64 px tall, the full width of the list), so a thumb lands on
 * it anywhere at 375 px. The state sits in a pill on the right («Juega» when the game
 * has no state of its own); a fresh one is lit in the accent.
 */
export const Renglon = ({ fila }: { fila: FilaJuego }) => (
  <li>
    <Link
      href={fila.href}
      className={cn(
        "flex min-h-16 w-full items-center gap-3 rounded-2xl px-2 py-1 transition-colors hover:bg-surface active:bg-surface",
        focusRing,
      )}
      data-juego={fila.id}
      data-juegos="renglon"
    >
      <GameGlyph id={fila.id} posters={fila.posters} />
      <span className="min-w-0 flex-1 truncate font-serif text-[17px] font-semibold text-paper">
        {fila.name}
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
          fila.fresh ? "bg-accent/15 text-accent" : "bg-white/[0.06] text-fog",
        )}
        data-juegos="estado"
      >
        {fila.estado ?? "Juega"}
      </span>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4 shrink-0 text-fog"
        aria-hidden="true"
      >
        <path d="m9 6 6 6-6 6" />
      </svg>
    </Link>
  </li>
);
