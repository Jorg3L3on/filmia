import Link from "next/link";
import { TeTocaBlock } from "@/components/juegos/RetosUi";
import { cn } from "@/lib/cn";
import type { Ahora } from "@/lib/juegos/portada-ahora";
import { focusRing } from "@/lib/ui";

export type Marcador = { dailiesPlayed: number; dailiesTotal: number; daysInRow: number };

/**
 * The big «Juega ahora» card on top of Extras (FIL-I76). Step 1 holds its place with a plain
 * version of each case; step 2 turns it into the card with real posters and one button.
 */
export const JuegaAhora = ({ ahora, marcador, countdown, now }: { ahora: Ahora; marcador: Marcador; countdown: string; now: Date }) => (
  <section aria-label="Juega ahora" className="flex min-h-[12rem] flex-col gap-3 rounded-[1.5rem] border border-dashed border-line p-3" data-juegos="juega-ahora" data-ahora={ahora.kind}>
    <p className="text-xs text-fog tabular-nums" data-juegos="marcador">
      {marcador.dailiesPlayed} de {marcador.dailiesTotal} {marcador.dailiesTotal === 1 ? "diaria" : "diarias"} hoy · {marcador.daysInRow}{" "}
      {marcador.daysInRow === 1 ? "día seguido" : "días seguidos"}
    </p>
    {ahora.kind === "reto" ? <TeTocaBlock items={ahora.retos} now={now} /> : null}
    {(ahora.kind === "diaria" || ahora.kind === "primera") && ahora.diaria ? (
      <Link
        href={ahora.diaria.href}
        className={cn("inline-flex min-h-11 items-center justify-center self-start rounded-full bg-accent px-5 text-sm font-semibold text-ink", focusRing)}
        data-juego={ahora.diaria.id}
      >
        {ahora.kind === "primera" ? `Empieza con ${ahora.diaria.name}` : `${ahora.diaria.state === "half" ? "Sigue" : "Juega"} ${ahora.diaria.name}`}
      </Link>
    ) : null}
    {ahora.kind === "cerrado" ? <p className="text-sm text-paper">Ya jugaste todas las diarias. Las nuevas llegan en {countdown}.</p> : null}
  </section>
);
