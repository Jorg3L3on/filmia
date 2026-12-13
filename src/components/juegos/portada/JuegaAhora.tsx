import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { GameGlyph } from "@/components/juegos/portada/GameGlyph";
import { mxToday } from "@/lib/cine-core";
import { cn } from "@/lib/cn";
import { JUEGOS } from "@/lib/juegos/core";
import { ahoraBoton, loadAhoraPosters, type Ahora } from "@/lib/juegos/portada-ahora";
import { expiresLine } from "@/lib/juegos/retos/core";
import { focusRing } from "@/lib/ui";

export type Marcador = { dailiesPlayed: number; dailiesTotal: number; daysInRow: number };

type Texto = { eyebrow: string; title: string; line: string; glyph: string };

const lineOf = (id: string) => JUEGOS.find((juego) => juego.id === id)?.line ?? "";

/** The card's words for each case. */
const textoOf = (ahora: Ahora, countdown: string, now: Date): Texto => {
  switch (ahora.kind) {
    case "reto": {
      const [first, ...rest] = ahora.retos;
      const more = rest.length === 0 ? "" : rest.length === 1 ? " · y 1 reto más" : ` · y ${rest.length} retos más`;
      return {
        eyebrow: ahora.retos.length === 1 ? "Te toca · 1 reto" : `Te toca · ${ahora.retos.length} retos`,
        title: `${first!.fromName} te retó`,
        line: `${first!.line}. ${expiresLine(first!.expiresAt, now)}${more}.`,
        glyph: first!.juego,
      };
    }
    case "diaria":
      return {
        eyebrow: ahora.diaria.state === "half" ? "Juega ahora · la dejaste a medias" : "Juega ahora · la diaria que te falta",
        title: ahora.diaria.name,
        line: lineOf(ahora.diaria.id),
        glyph: ahora.diaria.id,
      };
    case "cerrado":
      return {
        eyebrow: "Día cerrado",
        title: "Ya jugaste todas",
        line: `Las nuevas diarias llegan en ${countdown}.`,
        glyph: "cerrado",
      };
    case "primera":
      return {
        eyebrow: "Primera vez en Extras",
        title: ahora.diaria ? `Empieza con ${ahora.diaria.name}` : "Juegos de cine, cada día",
        line: ahora.diaria
          ? `Una partida al día, la misma para todos. ${lineOf(ahora.diaria.id)}`
          : "Una partida al día, la misma para todos, y retos con tu gente.",
        glyph: ahora.diaria?.id ?? "primera",
      };
  }
};

/** Three real posters fanned out, or the game's own drawing when it has no film behind it. */
const Arte = ({ posters, glyph }: { posters: string[]; glyph: string }) =>
  posters.length === 0 ? (
    <GameGlyph id={glyph} large />
  ) : (
    <span className="relative block h-[8.75rem] w-[7.5rem] shrink-0 lg:h-[10.5rem] lg:w-[9rem]" aria-hidden="true" data-juegos="ahora-posters">
      {posters.map((posterPath, index) => (
        <span
          key={posterPath}
          className={cn(
            "absolute top-1 h-[6.75rem] w-[4.5rem] overflow-hidden rounded-[10px] border border-white/15 shadow-[0_14px_28px_-12px_#000] lg:h-[8.25rem] lg:w-[5.5rem]",
            posters.length === 1
              ? "left-1/2 -translate-x-1/2"
              : index === 0
                ? "left-0 -rotate-[9deg]"
                : index === 1
                  ? "left-[1.5rem] z-[2] top-3 lg:left-[1.75rem]"
                  : "left-[3rem] z-[1] rotate-[9deg] lg:left-[3.5rem]",
          )}
        >
          <PosterImage name="" posterPath={posterPath} sizes="88px" tmdbSize="w185" ratio="fill" />
        </span>
      ))}
    </span>
  );

const marcadorLine = ({ dailiesPlayed, dailiesTotal, daysInRow }: Marcador) =>
  `${dailiesPlayed} de ${dailiesTotal} ${dailiesTotal === 1 ? "diaria" : "diarias"} hoy · ${
    daysInRow === 0 ? "sin racha todavía" : daysInRow === 1 ? "1 día seguido" : `${daysInRow} días seguidos`
  }`;

/**
 * The big «Juega ahora» card on top of Extras (FIL-I76-2): what to play now, with real posters of
 * the game's round and one button; the streak and today's dailies in one line at the bottom.
 */
export const JuegaAhora = async ({ ahora, marcador, countdown, now }: { ahora: Ahora; marcador: Marcador; countdown: string; now: Date }) => {
  const posters = await loadAhoraPosters(ahora, mxToday(now)).catch(() => [] as string[]);
  const texto = textoOf(ahora, countdown, now);
  const boton = ahoraBoton(ahora);
  return (
    <section
      aria-labelledby="juega-ahora"
      className="relative flex flex-col gap-4 overflow-hidden rounded-[1.75rem] border border-accent/40 bg-[linear-gradient(150deg,rgba(255,122,69,.2),rgba(255,122,69,0)_58%),var(--surface)] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,.05)] lg:p-5"
      data-juegos="juega-ahora"
      data-ahora={ahora.kind}
    >
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">{texto.eyebrow}</p>
          <h2 id="juega-ahora" className="font-serif text-[1.65rem] font-semibold leading-[1.05] text-paper lg:text-[2rem]">
            {texto.title}
          </h2>
          {texto.line ? <p className="text-sm leading-snug text-fog">{texto.line}</p> : null}
        </div>
        <Arte posters={posters} glyph={texto.glyph} />
      </div>
      {boton ? (
        <Link
          href={boton.href}
          className={cn(
            "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-accent px-6 text-base font-semibold text-[#1c0c04] lg:w-auto lg:self-start",
            focusRing,
          )}
          data-juegos="ahora-boton"
        >
          {boton.label}
        </Link>
      ) : null}
      <p className="border-t border-line pt-3 text-xs text-fog tabular-nums" data-juegos="marcador">
        {marcadorLine(marcador)}
      </p>
    </section>
  );
};
